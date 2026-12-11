import { z } from "zod";
export const accountEmail = z.string().trim().email().max(254).transform(value => value.toLowerCase());
export const accountPassword = z.string().min(12).max(128).refine(value => value.trim().length >= 12, "Usa al menos 12 caracteres.");
export const accountCredentials = z.object({ email: accountEmail, password: accountPassword }).strict();
