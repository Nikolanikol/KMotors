import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  encarDirectAllowed,
  encarFailureReason,
  FAILS_TO_OPEN,
  OPEN_MS,
  reportEncarDirect,
  resetEncarDirect,
  TRIAL_MS,
} from "@/lib/encarDirect";
import { fetchVehicleData } from "@/lib/vehicle";
import { fetchVehicleRecord } from "@/lib/vehicleRecord";
import { fetchVehicleInspection } from "@/lib/vehicleInspection";
import { probeVehicle, resetVehicleProbe } from "@/lib/vehicleProbe";

function failTimes(n: number, now: number) {
  for (let i = 0; i < n; i++) reportEncarDirect(false, "TypeError: fetch failed", now);
}

beforeEach(() => {
  resetEncarDirect();
  vi.restoreAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("предохранитель прямого пути к Encar", () => {
  it("открыт, пока сбоев подряд меньше FAILS_TO_OPEN", () => {
    failTimes(FAILS_TO_OPEN - 1, 1_000);
    expect(encarDirectAllowed(1_000)).toBe(true);
  });

  it("закрывается на OPEN_MS после FAILS_TO_OPEN сбоев подряд — и пишет в лог один раз", () => {
    const warn = vi.mocked(console.warn);
    failTimes(FAILS_TO_OPEN + 3, 1_000);
    expect(encarDirectAllowed(1_000)).toBe(false);
    expect(encarDirectAllowed(1_000 + OPEN_MS - 1)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain("fetch failed");
  });

  it("ответ Encar между сбоями обнуляет счёт — нужны сбои ПОДРЯД", () => {
    failTimes(FAILS_TO_OPEN - 1, 1_000);
    reportEncarDirect(true, "", 1_000);
    failTimes(FAILS_TO_OPEN - 1, 1_000);
    expect(encarDirectAllowed(1_000)).toBe(true);
  });

  it("после паузы пускает ровно один пробный запрос; не ответил — снова пауза и строка в лог", () => {
    const warn = vi.mocked(console.warn);
    failTimes(FAILS_TO_OPEN, 1_000);
    const later = 1_000 + OPEN_MS;
    expect(encarDirectAllowed(later)).toBe(true); // пробный
    expect(encarDirectAllowed(later)).toBe(false); // остальные ждут его итога
    reportEncarDirect(false, "TypeError: fetch failed", later);
    expect(encarDirectAllowed(later + 1)).toBe(false);
    expect(encarDirectAllowed(later + OPEN_MS - 1)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("пробный ответил — путь снова открыт, в логе «снова отвечает»", () => {
    failTimes(FAILS_TO_OPEN, 1_000);
    const later = 1_000 + OPEN_MS;
    expect(encarDirectAllowed(later)).toBe(true);
    reportEncarDirect(true, "", later);
    expect(encarDirectAllowed(later)).toBe(true);
    expect(encarDirectAllowed(later)).toBe(true);
    expect(vi.mocked(console.info)).toHaveBeenCalledWith(expect.stringContaining("снова отвечает"));
  });

  it("пробный, не отчитавшийся за TRIAL_MS, перестаёт держать остальных", () => {
    failTimes(FAILS_TO_OPEN, 1_000);
    const later = 1_000 + OPEN_MS;
    expect(encarDirectAllowed(later)).toBe(true);
    expect(encarDirectAllowed(later + TRIAL_MS - 1)).toBe(false);
    expect(encarDirectAllowed(later + TRIAL_MS)).toBe(true);
  });

  it("причина сбоя: имя, сообщение и код из cause", () => {
    const e = Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } });
    expect(encarFailureReason(e)).toBe("TypeError: fetch failed (ECONNRESET)");
    expect(encarFailureReason(null)).toBe("unknown");
  });
});

describe("карточка при закрытом прямом пути", () => {
  const PROXY_JSON = { category: { manufacturerEnglishName: "Kia" }, advertisement: { price: 1990 } };

  it("данные машины: после FAILS_TO_OPEN сбоев идём сразу в прокси, прямой запрос не уходит", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.startsWith("https://api.encar.com/")) throw new TypeError("fetch failed");
      return { ok: true, status: 200, json: async () => PROXY_JSON } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);

    for (let i = 0; i < FAILS_TO_OPEN; i++) {
      expect(await fetchVehicleData("43179799")).toEqual(PROXY_JSON);
    }
    fetchMock.mockClear();

    expect(await fetchVehicleData("43179799")).toEqual(PROXY_JSON);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("encar-proxy-main.onrender.com/api/vehicle/43179799");
  });

  it("честный 404 от Encar — «продана» (null) и путь считается живым", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 404, headers: new Headers(), text: async () => "" }) as unknown as Response),
    );
    failTimes(FAILS_TO_OPEN - 1, Date.now());
    expect(await fetchVehicleData("42226630")).toBeNull();
    failTimes(FAILS_TO_OPEN - 1, Date.now());
    expect(encarDirectAllowed()).toBe(true);
  });

  it("история и лист осмотра: без запроса и без строки в лог, блок просто не рисуется", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    failTimes(FAILS_TO_OPEN, Date.now());
    vi.mocked(console.warn).mockClear();

    expect(await fetchVehicleRecord(43179799, "385서9467")).toBeNull();
    expect(await fetchVehicleInspection(43179799)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.mocked(console.warn)).not.toHaveBeenCalled();
  });

  it("проба в middleware: «неизвестно» без запроса", async () => {
    resetVehicleProbe();
    failTimes(FAILS_TO_OPEN, Date.now());
    const f = vi.fn();
    expect(await probeVehicle("43179799", f)).toBe("unknown");
    expect(f).not.toHaveBeenCalled();
  });
});
