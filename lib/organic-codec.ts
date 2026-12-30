import { BlobSource, EncodedPacketSink, Input, MP4, VideoSampleSink } from "mediabunny";

const advice = "Exporta un MP4 con vídeo H.264 SDR de 8 bits y vuelve a cargarlo.";
class InvalidVideo extends Error {
  constructor(reason: string) {
    super(reason + " " + advice);
  }
}

// La extensión .mp4 también admite HEVC Main 10, que puede reproducir solo audio en el visor.
export async function checkOrganicVideo(file: File): Promise<void> {
  const input = new Input({ formats: [MP4], source: new BlobSource(file) });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new InvalidVideo("Falta la pista de vídeo.");
    const codec = await track.getCodec();
    if (codec !== "avc") {
      throw new InvalidVideo(
        codec === "hevc"
          ? "En HEVC (H.265) puede oírse la voz y quedarse fija la portada."
          : "La pista de vídeo no es H.264.",
      );
    }

    // profile_idc de Baseline, Main, Extended y High. Excluye High 10, 4:2:2 y 4:4:4.
    const tag = await track.getCodecParameterString();
    const color = await track.getColorSpace();
    if (
      !tag ||
      !/^avc[13]\.(42|4d|58|64)[0-9a-f]{4}$/i.test(tag) ||
      (await track.hasHighDynamicRange()) ||
      String(color.matrix) === "bt2020-ncl"
    ) {
      throw new InvalidVideo("El perfil de vídeo o su rango de color no es compatible con el visor.");
    }

    const packets = new EncodedPacketSink(track);
    const first = await packets.getFirstPacket();
    if (!first?.data.length || !(await packets.getNextPacket(first))?.data.length)
      throw new InvalidVideo("Faltan fotogramas de vídeo.");

    if (
      typeof document !== "undefined" &&
      !document.createElement("video").canPlayType('video/mp4; codecs="' + tag + '"')
    )
      throw new InvalidVideo("Este navegador no puede reproducir la pista de vídeo.");
    // Si hay WebCodecs, comprobar que el primer fotograma se decodifica de verdad.
    if (typeof VideoDecoder !== "undefined") {
      const sample = await new VideoSampleSink(track).getSample(await track.getFirstTimestamp());
      if (!sample) throw new InvalidVideo("No se pudo leer el primer fotograma.");
      sample.close();
    }
  } catch (error) {
    if (error instanceof InvalidVideo) throw error;
    throw new InvalidVideo("No se pudo leer el vídeo. El archivo puede estar incompleto.");
  } finally {
    input.dispose();
  }
}
