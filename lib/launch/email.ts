import { Resend } from "resend";
export async function sendLaunchReset(email: string, key: string) {
  const result = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: process.env.EMAIL_FROM || "FisioFit App <noreply@fisiofitteam.com>",
    to: email,
    subject: "Tu acceso al reto RECUPERA",
    text: `Abre este enlace para cambiar tu contraseña del reto. Caduca en 30 minutos y solo sirve una vez.\n\nhttps://app.fisiofitteam.com/reto-recupera#clave=${key}\n\nSi no lo has pedido, ignora este correo. Tu contraseña no ha cambiado.`,
  });
  return !result.error;
}
