import { and, desc, eq, gte, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, schema } from "./db";
import { HttpError } from "./http";
import type { User } from "./auth";

/**
 * Study together. This is the one place where one student's information reaches another, so it is deliberately tiny:
 * a student's NAME, whether they are online, and the state of an invite or shared timer between the two of them.
 * Never courses, marks, plans, photos, email or enrolment numbers.
 *
 * A student is listed or searchable only if they have not switched themselves off (users.show_in_directory).
 * Invites and shared sessions can only be read or changed by the two people on them.
 */

const ONLINE_MS = 150_000; // seen within the last 2.5 minutes
const SESSION_GRACE_MS = 2 * 60_000;
const DECLINE_COOLDOWN_MS = 24 * 3600_000;
export const FOCUS_CHOICES = [15, 25, 45, 60] as const;
const MAX_OUTGOING_PENDING = 15;

export type PersonState = "none" | "buddy" | "invited" | "invites-you";
export interface Person {
  /** An unguessable handle used only to invite this person. Not their id. */
  handle: string;
  name: string;
  online: boolean;
  state: PersonState;
}
export interface BuddyLink extends Omit<Person, "state"> {
  linkId: string;
}
export interface TogetherSession {
  id: string;
  linkId: string;
  buddyName: string;
  focusMinutes: number;
  startedAt: string;
  endsAt: string;
  startedByMe: boolean;
  iJoined: boolean;
  buddyJoined: boolean;
}
export interface TogetherState {
  serverNow: string;
  showInDirectory: boolean;
  buddies: BuddyLink[];
  incoming: BuddyLink[];
  outgoing: BuddyLink[];
  session: TogetherSession | null;
  online: Person[];
}

const cutoff = () => new Date(Date.now() - ONLINE_MS).toISOString();
const online = (lastSeen: string | null) => !!lastSeen && lastSeen >= cutoff();

export async function touchPresence(userId: string) {
  await db.update(schema.users).set({ lastSeenAt: new Date().toISOString() }).where(eq(schema.users.id, userId));
}

/** The invite/link row between two students, in either direction. */
async function linkBetween(a: string, b: string) {
  const [row] = await db
    .select()
    .from(schema.studyBuddies)
    .where(or(and(eq(schema.studyBuddies.requesterId, a), eq(schema.studyBuddies.addresseeId, b)), and(eq(schema.studyBuddies.requesterId, b), eq(schema.studyBuddies.addresseeId, a))))
    .limit(1);
  return row ?? null;
}

/** A link the signed-in student is one of the two people on. Anyone else gets a plain 404. */
async function ownedLink(userId: string, linkId: string) {
  const [row] = await db
    .select()
    .from(schema.studyBuddies)
    .where(and(eq(schema.studyBuddies.id, linkId), or(eq(schema.studyBuddies.requesterId, userId), eq(schema.studyBuddies.addresseeId, userId))))
    .limit(1);
  if (!row) throw new HttpError(404, "Not found");
  return row;
}

/** A shared session on a link the student belongs to. */
async function ownedSession(userId: string, sessionId: string) {
  const [row] = await db
    .select({ session: schema.togetherSessions, link: schema.studyBuddies })
    .from(schema.togetherSessions)
    .innerJoin(schema.studyBuddies, eq(schema.studyBuddies.id, schema.togetherSessions.buddyId))
    .where(and(eq(schema.togetherSessions.id, sessionId), or(eq(schema.studyBuddies.requesterId, userId), eq(schema.studyBuddies.addresseeId, userId))))
    .limit(1);
  if (!row) throw new HttpError(404, "Not found");
  return row;
}

const endsAt = (startedAt: string, minutes: number) => new Date(new Date(startedAt).getTime() + minutes * 60_000).toISOString();

/** Everything the Study together page shows for this student, and nothing about anyone else beyond names. */
export async function togetherState(me: User): Promise<TogetherState> {
  await touchPresence(me.id);

  // the other person on each of my links, whichever way the invite went
  const other = alias(schema.users, "other");
  const rows = await db
    .select({ link: schema.studyBuddies, other: { id: other.id, slug: other.slug, name: other.name, lastSeenAt: other.lastSeenAt } })
    .from(schema.studyBuddies)
    .innerJoin(other, eq(other.id, sql`case when ${schema.studyBuddies.requesterId} = ${me.id} then ${schema.studyBuddies.addresseeId} else ${schema.studyBuddies.requesterId} end`))
    .where(or(eq(schema.studyBuddies.requesterId, me.id), eq(schema.studyBuddies.addresseeId, me.id)));

  const buddies: BuddyLink[] = [];
  const incoming: BuddyLink[] = [];
  const outgoing: BuddyLink[] = [];
  const stateByUser = new Map<string, PersonState>();
  for (const r of rows) {
    const person = { linkId: r.link.id, handle: r.other.slug, name: r.other.name, online: online(r.other.lastSeenAt) };
    if (r.link.status === "ACCEPTED") {
      buddies.push(person);
      stateByUser.set(r.other.id, "buddy");
    } else if (r.link.status === "PENDING") {
      if (r.link.requesterId === me.id) {
        outgoing.push(person);
        stateByUser.set(r.other.id, "invited");
      } else {
        incoming.push(person);
        stateByUser.set(r.other.id, "invites-you");
      }
    }
  }
  buddies.sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));

  // the active shared session, if any (an overrun one is closed here)
  let session: TogetherSession | null = null;
  const linkIds = rows.filter((r) => r.link.status === "ACCEPTED").map((r) => r.link.id);
  if (linkIds.length) {
    const active = await db.select().from(schema.togetherSessions).where(and(inArray(schema.togetherSessions.buddyId, linkIds), eq(schema.togetherSessions.status, "ACTIVE")));
    for (const s of active) {
      if (new Date(endsAt(s.startedAt, s.focusMinutes)).getTime() + SESSION_GRACE_MS < Date.now()) {
        await db.update(schema.togetherSessions).set({ status: "ENDED", endedAt: new Date().toISOString() }).where(eq(schema.togetherSessions.id, s.id));
        continue;
      }
      const joins = await db.select({ userId: schema.togetherJoins.userId }).from(schema.togetherJoins).where(eq(schema.togetherJoins.sessionId, s.id));
      const buddy = buddies.find((b) => b.linkId === s.buddyId);
      session = {
        id: s.id,
        linkId: s.buddyId,
        buddyName: buddy?.name ?? "Your buddy",
        focusMinutes: s.focusMinutes,
        startedAt: s.startedAt,
        endsAt: endsAt(s.startedAt, s.focusMinutes),
        startedByMe: s.startedBy === me.id,
        iJoined: joins.some((j) => j.userId === me.id),
        buddyJoined: joins.some((j) => j.userId !== me.id),
      };
      break;
    }
  }

  // who is on the app right now: only people who have not hidden themselves, name and state only
  const onlineRows = await db
    .select({ id: schema.users.id, slug: schema.users.slug, name: schema.users.name, lastSeenAt: schema.users.lastSeenAt })
    .from(schema.users)
    .where(and(eq(schema.users.showInDirectory, true), ne(schema.users.id, me.id), gte(schema.users.lastSeenAt, cutoff())))
    .orderBy(desc(schema.users.lastSeenAt))
    .limit(40);
  const onlineList: Person[] = onlineRows.map((u) => ({ handle: u.slug, name: u.name, online: true, state: stateByUser.get(u.id) ?? "none" }));

  return { serverNow: new Date().toISOString(), showInDirectory: me.showInDirectory, buddies, incoming, outgoing, session, online: onlineList };
}

/** Find classmates by name. Needs at least two letters, returns at most 20, never anyone who has hidden themselves. */
export async function searchPeople(me: User, rawQuery: string): Promise<Person[]> {
  const q = rawQuery.trim().slice(0, 40);
  if (q.length < 2) return [];
  const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const found = await db
    .select({ id: schema.users.id, slug: schema.users.slug, name: schema.users.name, lastSeenAt: schema.users.lastSeenAt })
    .from(schema.users)
    .where(and(eq(schema.users.showInDirectory, true), ne(schema.users.id, me.id), ilike(schema.users.name, pattern)))
    .orderBy(schema.users.name)
    .limit(20);
  if (!found.length) return [];
  const links = await db
    .select()
    .from(schema.studyBuddies)
    .where(
      or(
        and(eq(schema.studyBuddies.requesterId, me.id), inArray(schema.studyBuddies.addresseeId, found.map((f) => f.id))),
        and(eq(schema.studyBuddies.addresseeId, me.id), inArray(schema.studyBuddies.requesterId, found.map((f) => f.id)))
      )
    );
  const stateFor = (otherId: string): PersonState => {
    const l = links.find((x) => x.requesterId === otherId || x.addresseeId === otherId);
    if (!l) return "none";
    if (l.status === "ACCEPTED") return "buddy";
    if (l.status === "PENDING") return l.requesterId === me.id ? "invited" : "invites-you";
    return "none";
  };
  return found.map((f) => ({ handle: f.slug, name: f.name, online: online(f.lastSeenAt), state: stateFor(f.id) }));
}

export async function invite(me: User, handle: string): Promise<{ accepted: boolean }> {
  // only someone who is listed can be invited; a hidden student looks exactly like a missing one
  const [target] = await db.select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.slug, handle), eq(schema.users.showInDirectory, true))).limit(1);
  if (!target) throw new HttpError(404, "Not found");
  if (target.id === me.id) throw new HttpError(400, "You can't invite yourself.");

  const existing = await linkBetween(me.id, target.id);
  if (existing) {
    if (existing.status === "ACCEPTED") throw new HttpError(409, "You're already study buddies.");
    if (existing.status === "PENDING") {
      if (existing.requesterId === target.id) {
        // they already invited me: inviting back means yes
        await db.update(schema.studyBuddies).set({ status: "ACCEPTED", respondedAt: new Date().toISOString() }).where(eq(schema.studyBuddies.id, existing.id));
        return { accepted: true };
      }
      throw new HttpError(409, "You've already invited them.");
    }
    // DECLINED: if THEY said no, wait a day; if I was the one who declined, I can reach out freely
    if (existing.addresseeId === target.id && existing.respondedAt && Date.now() - new Date(existing.respondedAt).getTime() < DECLINE_COOLDOWN_MS) {
      throw new HttpError(409, "They said not right now. Try again tomorrow.");
    }
    await db.update(schema.studyBuddies).set({ requesterId: me.id, addresseeId: target.id, status: "PENDING", respondedAt: null, createdAt: new Date().toISOString() }).where(eq(schema.studyBuddies.id, existing.id));
    return { accepted: false };
  }

  const pending = await db.select({ id: schema.studyBuddies.id }).from(schema.studyBuddies).where(and(eq(schema.studyBuddies.requesterId, me.id), eq(schema.studyBuddies.status, "PENDING")));
  if (pending.length >= MAX_OUTGOING_PENDING) throw new HttpError(409, "You have a lot of invites waiting. Wait for some replies first.");
  await db.insert(schema.studyBuddies).values({ requesterId: me.id, addresseeId: target.id }).onConflictDoNothing();
  return { accepted: false };
}

export async function respond(me: User, linkId: string, action: "accept" | "decline") {
  const link = await ownedLink(me.id, linkId);
  if (link.addresseeId !== me.id || link.status !== "PENDING") throw new HttpError(404, "Not found");
  await db
    .update(schema.studyBuddies)
    .set({ status: action === "accept" ? "ACCEPTED" : "DECLINED", respondedAt: new Date().toISOString() })
    .where(eq(schema.studyBuddies.id, link.id));
}

/** Cancel an invite you sent, or stop being study buddies. (An invite sent to you is answered with respond().) */
export async function removeLink(me: User, linkId: string) {
  const link = await ownedLink(me.id, linkId);
  if (link.status === "PENDING" && link.requesterId !== me.id) throw new HttpError(400, "Accept or decline this invite instead.");
  await db.delete(schema.studyBuddies).where(eq(schema.studyBuddies.id, link.id));
}

export async function startSession(me: User, linkId: string, focusMinutes: number) {
  const link = await ownedLink(me.id, linkId);
  if (link.status !== "ACCEPTED") throw new HttpError(409, "You need to be study buddies first.");
  // close an overrun session so a new one can start
  const [running] = await db.select().from(schema.togetherSessions).where(and(eq(schema.togetherSessions.buddyId, link.id), eq(schema.togetherSessions.status, "ACTIVE"))).limit(1);
  if (running) {
    if (new Date(endsAt(running.startedAt, running.focusMinutes)).getTime() + SESSION_GRACE_MS > Date.now()) throw new HttpError(409, "You already have a session going.");
    await db.update(schema.togetherSessions).set({ status: "ENDED", endedAt: new Date().toISOString() }).where(eq(schema.togetherSessions.id, running.id));
  }
  const [created] = await db.insert(schema.togetherSessions).values({ buddyId: link.id, startedBy: me.id, focusMinutes }).returning();
  await db.insert(schema.togetherJoins).values({ sessionId: created.id, userId: me.id });
  return created.id;
}

export async function sessionAction(me: User, sessionId: string, action: "join" | "end") {
  const { session } = await ownedSession(me.id, sessionId);
  if (session.status !== "ACTIVE") throw new HttpError(409, "That session has finished.");
  if (action === "join") await db.insert(schema.togetherJoins).values({ sessionId: session.id, userId: me.id }).onConflictDoNothing();
  else await db.update(schema.togetherSessions).set({ status: "ENDED", endedAt: new Date().toISOString() }).where(eq(schema.togetherSessions.id, session.id));
}

/**
 * The friends a student has on StudyNest (accepted study buddies), for the Plan page. Names only: nothing about
 * when a friend is free, online or what they are studying.
 */
export async function friendsOnApp(me: User): Promise<string[]> {
  const other = alias(schema.users, "other");
  const rows = await db
    .select({ name: other.name })
    .from(schema.studyBuddies)
    .innerJoin(other, eq(other.id, sql`case when ${schema.studyBuddies.requesterId} = ${me.id} then ${schema.studyBuddies.addresseeId} else ${schema.studyBuddies.requesterId} end`))
    .where(and(eq(schema.studyBuddies.status, "ACCEPTED"), or(eq(schema.studyBuddies.requesterId, me.id), eq(schema.studyBuddies.addresseeId, me.id))));
  return rows.map((r) => r.name).sort((a, b) => a.localeCompare(b));
}
