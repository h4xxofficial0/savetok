const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const fail = (pesan, status = 400) => new Response(pesan, { status });
const isTikTok = (u) => u.protocol === "https:" && (u.hostname === "tiktok.com" || u.hostname.endsWith(".tiktok.com"));

export default async (req) => {
  let link;
  try { link = new URL(new URL(req.url).searchParams.get("url")); }
  catch { return fail("Link tidak valid."); }
  if (!isTikTok(link)) return fail("Itu bukan link TikTok.");

  try {
    const page = await fetch(link, { headers: { "user-agent": UA, "accept-language": "en-US,en;q=0.9" } });
    const html = await page.text();
    const m = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) return fail("TikTok memblokir server atau halamannya berubah. Coba lagi.", 502);

    const item = JSON.parse(m[1]).__DEFAULT_SCOPE__?.["webapp.video-detail"]?.itemInfo?.itemStruct;
    const src = item?.video?.playAddr;
    if (!src) return fail("Video tidak ketemu (privat, dihapus, atau slide foto).", 404);

    const cookie = page.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const video = await fetch(src, { headers: { "user-agent": UA, referer: "https://www.tiktok.com/", cookie } });
    if (!video.ok) return fail("TikTok menolak unduhan (" + video.status + ").", 502);

    return new Response(video.body, {
      headers: {
        "content-type": "video/mp4",
        "content-disposition": `attachment; filename="tiktok-${String(item.id).replace(/\D/g, "")}.mp4"`,
      },
    });
  } catch {
    return fail("Gagal mengambil video. Coba lagi.", 502);
  }
};

export const config = { path: "/api/tiktok" };
