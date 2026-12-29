# ringmaster's own style guide

How the interface looks and behaves is in the shared [ui-guide.md](./ui-guide.md) and
[ui-forms.md](./ui-forms.md). This page holds only ringmaster's names, the component that plays each
part, and where it differs. Here it wins over them; lint wins over all three.

## Names

- **The home page is `Inicio`**: until the first areas land, an empty state that greets the member.
- **The menu has two groups**: `General` (`Inicio`) and `Administración` (`Personal`, for admins only).
  With so few links their titles do not show ([ui-guide.md](./ui-guide.md)).
- **Badges**: `Archivado` on a person, in `info`, and nothing on an active one.
- **A person in `Personal` is `una persona`**, never `un usuario` or `un miembro`: `Nueva persona`,
  `Persona archivada`.

## Which component plays each part

| Part                         | Component                                                   |
| ---------------------------- | ----------------------------------------------------------- |
| The app's frame              | `AppFrame` in `src/routes/_app.tsx`                         |
| Its menu and account         | `src/components/app-menu.tsx`, its links in `app-nav.ts`    |
| A page's top bar             | `TopBar`, `src/components/ui/top-bar.tsx`                   |
| A missing or failed page     | `src/components/ui/page-notice.tsx`                         |
| A list                       | `ListPage`, `useList` and `DataTable`, `src/components/ui/` |
| A record's page              | `RecordPage`, `src/components/ui/record-page.tsx`           |
| What it knows, and its links | `Facts` and `RecordRow`, `src/components/ui/`               |
| An empty state               | `EmptyState`, `src/components/ui/empty-state.tsx`           |
| A form                       | `SaveForm` and `useSave`, `src/components/save-form.tsx`    |
| Its fields                   | `Field` around a control, `src/components/ui/`              |
| A form over the page         | `Dialog`, `src/components/ui/dialog.tsx`                    |
| A question before an action  | `ConfirmDialog`, `src/components/ui/`                       |
| A toast                      | `toast`, `src/components/ui/toast.ts`                       |
| A page with no frame         | `CardPage`, `src/components/ui/card-page.tsx`               |

## Where it differs

- **The sign-in form is Clerk's own**, look and words
  ([ADR-0009](../adr/0009-staff-sign-in-through-clerk.md)); only the page around it is ours.
