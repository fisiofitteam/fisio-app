// Public key for sealing a single optional HeyGen API key directly in the CEO browser.
export const wrappingKey =
  "MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAz6UhD88i8vrooTCoNLcLKwVJW4wvHgxN9WDUv29ayJHqG/6ZqwV2qOlg0nvIgwqzhBTx9fXjpbk1V50M4qqQ5Wycxn6aMFZ8tNIGcKgWLPOy231ZBAepvnkoGkQ/yAdPPeD779UZhwUrSLMVbOHe9W+5holJ0eqRKdHRjFiP2N1qgv1PYUVJ8L0ZvHS2rei9SQxgJb8ndvqPGUTpZFmSSKJ9pYD8whLZh83qkfbxZYph6S8C3aTnVJvKmi1H9oADRdwPChm7nQ9r+sKWQSmXcbHBSU/ppFRMep7ll9M3ER7lVmEjvEHyogSGlviqFpH5SRVWfzP6IRLkuq3RUW4UlVD175dtBuueqGmYL8A/EUrhFmo3ugxVZ0Irjh71drFdyT+TEkiE4Yp3CPU+iavCGEFNT4mxUGoFmYj79d8AkcNV2Js8p5TTVpw+bZmOv6fKeDWjY4QcEJEQv0G6PNShtEsvfRT4AitmEJ01Ua19rn2yOZyG8G6N5k84hzRG57l7AgMBAAE=";
export async function sealAvatarKey(plain: string) {
  const key = await window.crypto.subtle.importKey(
    "spki",
    Uint8Array.from(atob(wrappingKey), (c) => c.charCodeAt(0)),
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["encrypt"],
  );
  const ciphertext = await window.crypto.subtle.encrypt(
    { name: "RSA-OAEP" },
    key,
    new TextEncoder().encode(plain.trim()),
  );
  return btoa(String.fromCharCode(...new Uint8Array(ciphertext)));
}
