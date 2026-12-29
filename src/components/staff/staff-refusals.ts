import type { Refusals } from "#/hooks/use-save.ts";
import { passwordLengthText } from "#/lib/password-change.ts";
import type {
  addStaffMember,
  changeMemberActive,
  editMember,
  resetStartingPassword,
} from "#/server/staff.functions.ts";

// What the staff's screens say to each refusal of the server.

type Answer = Awaited<
  ReturnType<
    | typeof addStaffMember
    | typeof changeMemberActive
    | typeof editMember
    | typeof resetStartingPassword
  >
>;

type StaffRefusal = Extract<Answer, { ok: false }>["reason"];

export const staffRefusals: Refusals<StaffRefusal> = {
  unauthenticated: { text: "Tu sesión terminó. Ingresá de nuevo." },
  forbidden: { text: "Solo un administrador puede cambiar el personal." },
  mustChangePassword: { text: "Antes tenés que cambiar tu contraseña inicial." },
  invalidInput: { text: "Revisá los datos." },
  notFound: { text: "Ya no encontramos a esta persona." },
  lastAdmin: { field: "roles", text: "Tiene que quedar un administrador activo." },
  emailTaken: { field: "email", text: "Ya hay una cuenta con ese correo." },
  passwordTooShort: { field: "password", text: passwordLengthText.short },
  passwordTooLong: { field: "password", text: passwordLengthText.long },
  passwordRejected: { field: "password", text: "Es demasiado común." },
};

/** What a staff screen can show: the answer, or one of the refusals it has a page for. */
export function shownStaff<Shown extends { ok: boolean; reason?: string }>(answer: Shown) {
  if (!answer.ok && answer.reason !== "forbidden" && answer.reason !== "notFound") {
    throw new Error(`the staff was refused: ${answer.reason}`);
  }
  return answer;
}
