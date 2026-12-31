import { profileSchema, registrationSchema } from "./contracts";

// El autocompletado móvil puede sustituir el prefijo por el número nacional.
// Inferimos España solo para nueve cifras nacionales. Respetamos otros prefijos.
export function signupPhone(raw: string) {
  const number = raw.replace(/[\s().\-\u200e\u200f]/g, "").replace(/^00/, "+");
  if (/^[6789]\d{8}$/.test(number)) return "+34" + number;
  if (/^34[6789]\d{8}$/.test(number)) return "+" + number;
  return number;
}

export type SignupFields = {
  goal: string; intent: string; name: string; phone: string;
  email: string; password: string; confirmPassword: string;
};
export type SignupIssue = { field: keyof SignupFields; message: string };

export function signupIssue(data: SignupFields, editing: boolean): SignupIssue | null {
  if (!profileSchema.shape.goal.safeParse(data.goal).success)
    return { field: "goal", message: "Escribe tu objetivo con al menos 3 caracteres." };
  if (!profileSchema.shape.intent.safeParse(data.intent).success)
    return { field: "intent", message: "Elige qué necesitas. Si tienes dudas, marca “Todavía no lo sé”." };
  if (editing) return null;
  const fields = registrationSchema.shape;
  if (!fields.name.safeParse(data.name).success)
    return { field: "name", message: "Escribe tu nombre con al menos 2 caracteres." };
  if (!fields.phone.safeParse(data.phone).success || (data.phone.startsWith("+34") && data.phone.length !== 12))
    return { field: "phone", message: "Escribe las 9 cifras de tu WhatsApp si es de España. Para otro país, incluye el prefijo con + o 00." };
  if (!fields.email.safeParse(data.email).success)
    return { field: "email", message: "Revisa tu email. Por ejemplo, nombre@ejemplo.com." };
  if (!fields.password.safeParse(data.password).success)
    return { field: "password", message: "Usa entre 12 y 128 caracteres. Los espacios del principio y del final no cuentan para el mínimo." };
  if (data.password !== data.confirmPassword)
    return { field: "confirmPassword", message: "Las contraseñas no coinciden. Vuelve a escribir la segunda." };
  return null;
}
