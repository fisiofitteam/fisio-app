import { Resend } from "resend";
export async function sendPasswordResetEmail(email: string, link: string) {
  const result = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: process.env.EMAIL_FROM || "FisioFit App <noreply@fisiofitteam.com>",
    to: email,
    subject: "Cambia tu contraseña del adaptador de WODs",
    text: `Abre este enlace para elegir una nueva contraseña. Caduca en 30 minutos y sirve una sola vez.\n\n${link}\n\nSi no lo has solicitado, ignora este correo. Tu contraseña no ha cambiado.`,
  });
  return !result.error;
}
