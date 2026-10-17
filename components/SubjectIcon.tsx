import { Brain, Briefcase, Shuffle, Banknote, Database, Mic, Handshake, Rocket, Book, type LucideProps } from "lucide-react";

const ICONS: Record<string, typeof Brain> = {
  brain: Brain,
  briefcase: Briefcase,
  shuffle: Shuffle,
  banknote: Banknote,
  database: Database,
  mic: Mic,
  handshake: Handshake,
  rocket: Rocket,
  book: Book,
};

export function SubjectIcon({ icon, ...props }: { icon: string } & LucideProps) {
  const Icon = ICONS[icon] ?? Book;
  return <Icon {...props} />;
}
