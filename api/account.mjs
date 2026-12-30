import { get, put, del } from "@vercel/blob";
import { accounts } from "../server/accounts.mjs";
export default accounts({
  async read(path) {
    const data = await get(path, { access: "private", useCache: false });
    if (!data) return null;
    if (data.statusCode !== 200 || !data.blob?.etag)
      throw Error("Missing storage metadata");
    return {
      value: await new Response(data.stream).json(),
      etag: data.blob.etag,
    };
  },
  write(path, value, etag) {
    return put(path, JSON.stringify(value), {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: !!etag,
      ...(etag ? { ifMatch: etag } : {}),
    });
  },
  remove(path, etag) {
    return del(path, { ifMatch: etag });
  },
});
