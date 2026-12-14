export async function launchRequest(
  url: string,
  body?: unknown,
  method = "POST",
) {
  const res = await fetch(url, {
    method: body === undefined ? "GET" : method,
    cache: "no-store",
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error(
      "No hemos podido conectar. Comprueba tu conexión y vuelve a intentarlo.",
    );
  }
  if (!res.ok)
    throw Object.assign(
      new Error(data.error || "No hemos podido guardar. Inténtalo otra vez."),
      { status: res.status },
    );
  return data;
}
