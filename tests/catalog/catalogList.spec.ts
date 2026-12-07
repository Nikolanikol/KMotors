import { afterEach, describe, expect, it, vi } from "vitest";
import { getCars } from "@/components/Catalog/Row/utils/service";
import { toProxyCatalogUrl } from "@/lib/encarQuery";

const LIST = { Count: 1, SearchResults: [{ Id: "42457243" }] };

const blockPage = () =>
  new Response('<html><script>location="/has_been_cr_blocked_xx.html"</script></html>', {
    status: 404,
    headers: { "content-type": "text/html" },
  });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("getCars (листинг каталога)", () => {
  it("Encar отдал серверу страницу блокировки (404 + HTML) → машины из прокси, а не «Ничего не найдено»", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.startsWith("https://api.encar.com") ? blockPage() : new Response(JSON.stringify(LIST), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await getCars("(And.Hidden.N.)");

    expect(res).toEqual({ data: LIST.SearchResults, count: 1, failed: false });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toContain("encar-proxy-main.onrender.com/api/catalog");
  });

  it("честный 404 (невалидный запрос, без HTML) → пусто, в прокси не ходим", async () => {
    const fetchMock = vi.fn(async () => new Response("", { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await getCars("garbage")).toEqual({ data: [], count: 0, failed: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("блокировка и прокси лежит → failed, а не «ничего не найдено»", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => (url.startsWith("https://api.encar.com") ? blockPage() : new Response("", { status: 502 })))
    );
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await getCars("(And.Hidden.N.)")).toMatchObject({ data: [], failed: true });
  });
});

describe("toProxyCatalogUrl", () => {
  it("поиск Encar → /api/catalog прокси, пустое смещение sr → 0", () => {
    expect(
      toProxyCatalogUrl("https://api.encar.com/search/car/list/premium?count=true&q=(A.)&sr=%7CModifiedDate%7C%7C20")
    ).toBe("https://encar-proxy-main.onrender.com/api/catalog?count=true&q=(A.)&sr=%7CModifiedDate%7C0%7C20");
  });

  it("заданное смещение не трогает", () => {
    expect(
      toProxyCatalogUrl("https://api.encar.com/search/car/list/general?count=true&q=(A.)&sr=%7CModifiedDate%7C40%7C20")
    ).toBe("https://encar-proxy-main.onrender.com/api/catalog?count=true&q=(A.)&sr=%7CModifiedDate%7C40%7C20");
  });

  it("не поиск Encar (уже прокси, карточка) → null", () => {
    expect(toProxyCatalogUrl("https://encar-proxy-main.onrender.com/api/catalog?q=x")).toBeNull();
    expect(toProxyCatalogUrl("https://api.encar.com/v1/readside/vehicle/1")).toBeNull();
  });
});
