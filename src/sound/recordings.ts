/** Fetches recordings of `public/assets/sounds/<folder>` by their names; those that cannot be had stay silent, and are told. Whether all came. */
export async function loadRecordings(context: BaseAudioContext, folder: string, names: readonly string[], buffers: Map<string, AudioBuffer>, get: (url: string) => Promise<Response> = (url) => fetch(url)): Promise<boolean> {
  const came = await Promise.all(
    names.map(async (name) => {
      try {
        const file = await get(`${import.meta.env.BASE_URL}assets/sounds/${folder}/${name}.mp3`);
        if (!file.ok) throw new Error(`${name}: HTTP ${file.status}`);
        buffers.set(name, await context.decodeAudioData(await file.arrayBuffer()));
        return true;
      } catch (error) {
        console.warn(`A recording stays silent (${folder})`, error);
        return false;
      }
    }),
  );
  return came.every(Boolean);
}
