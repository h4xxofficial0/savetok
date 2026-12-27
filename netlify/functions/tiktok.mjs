const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const fail = (pesan, status = 400) => new Response(pesan, { status });
const isTikTok = (u) => u.protocol === "https:" && (u.hostname === "tiktok.com" || u.hostname.endsWith(".tiktok.com"));

export default async (req) => {
  const q = new URL(req.url).searchParams;
  let link;
  try { link = new URL(q.get("url")); } catch { return fail("Link tidak valid."); }
  if (!isTikTok(link)) return fail("Itu bukan link TikTok.");

  try {
    const page = await fetch(link, { headers: { "user-agent": UA, "accept-language": "en-US,en;q=0.9" } });
    const m = (await page.text()).match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) return fail("TikTok memblokir server atau halamannya berubah. Coba lagi.", 502);

    const item = JSON.parse(m[1]).__DEFAULT_SCOPE__?.["webapp.video-detail"]?.itemInfo?.itemStruct;
    if (!item?.video?.playAddr) return fail("Video tidak ketemu (privat, dihapus, atau slide foto).", 404);

    const best = (item.video.bitrateInfo || [])
      .filter((b) => b.CodecType === "h264" && b.PlayAddr?.UrlList?.length)
      .sort((a, b) => b.Bitrate - a.Bitrate)[0];
    const files = {
      hd: best && { src: best.PlayAddr.UrlList.at(-1), size: Number(best.PlayAddr.DataSize) || 0, res: Math.min(best.PlayAddr.Width, best.PlayAddr.Height) || 0 },
      sd: { src: item.video.playAddr },
      audio: item.music?.playUrl && { src: item.music.playUrl },
    };

    const type = q.get("type");
    if (!type) {
      return Response.json({
        title: item.desc || "Tanpa judul",
        author: item.author?.uniqueId || "",
        cover: item.video.cover || "",
        hd: files.hd ? { size: files.hd.size, res: files.hd.res } : null,
        audio: Boolean(files.audio),
      });
    }

    const file = Object.hasOwn(files, type) && files[type];
    if (!file) return fail("Pilihan itu tidak tersedia untuk video ini.", 404);

    const cookie = page.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const media = await fetch(file.src, { headers: { "user-agent": UA, referer: "https://www.tiktok.com/", cookie } });
    if (!media.ok) return fail("TikTok menolak unduhan (" + media.status + ").", 502);

    const mime = type !== "audio" ? "video/mp4" : media.headers.get("content-type") || "audio/mpeg";
    const ext = type !== "audio" ? "mp4" : mime.includes("mp4") ? "m4a" : "mp3";
    const id = String(item.id).replace(/\D/g, "");
    return new Response(media.body, {
      headers: { "content-type": mime, "content-disposition": `attachment; filename="savetok-${id}-${type}.${ext}"` },
    });
  } catch {
    return fail("Gagal mengambil video. Coba lagi.", 502);
  }
};

export const config = { path: "/api/tiktok" };
