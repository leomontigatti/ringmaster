import { Badge } from "#/components/ui/badge.tsx";

/** Beside the name of a person who is archived; an active one says nothing. */
export const ArchivedBadge = ({ active }: { active: boolean }) =>
  !active && <Badge variant="info">Archivado</Badge>;
