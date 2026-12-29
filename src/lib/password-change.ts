import * as z from "zod";

import { requiredText } from "#/lib/form-text.ts";

export const minPasswordLength = 8;
/** Clerk refuses a longer password. It counts UTF-8 bytes: "ñ" takes two, an emoji four. */
const maxPasswordBytes = 72;

export const passwordHint = "Entre 8 y 72 caracteres.";

export function fitsMaxPasswordBytes(password: string) {
  return new TextEncoder().encode(password).length <= maxPasswordBytes;
}

/** What to say of a password that is no good for its length. */
export const passwordLengthText = { short: "Es muy corta.", long: "Es muy larga." };

const newPasswordSchema = z
  .string()
  .min(minPasswordLength, passwordLengthText.short)
  .refine(fitsMaxPasswordBytes, passwordLengthText.long);

/** What is wrong with a password being chosen, as far as it can be told before the server. */
export const newPasswordProblem = (password: string) =>
  password === "" ? requiredText : newPasswordSchema.safeParse(password).error?.issues[0]?.message;

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: newPasswordSchema,
});
