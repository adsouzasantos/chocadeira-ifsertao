"use client";

import { Eye, LineChart, Link2Off, SlidersHorizontal, ThermometerSun, Waves } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { SharedBatchCard } from "@/components/batches/shared-batch";
import { AlarmItem } from "@/components/instrumentation/alarm-list";
import { ConnectivityCard } from "@/components/instrumentation/connectivity-card";
import { HistoryCharts } from "@/components/instrumentation/history-charts";
import { LiveStatus } from "@/components/instrumentation/live-status";
import { MetricCard } from "@/components/instrumentation/metric-card";
import { WaterCard } from "@/components/instrumentation/water-card";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { connectionState, formatPct, formatRange, formatTemp, num, rangeStatus } from "@/lib/instrumentation";
import { createClient } from "@/lib/supabase/client";
import type { Alarm, AlarmSettings, Device, SharedIncubator } from "@/lib/types";

const POLL_MS = 5_000;

/** Painel ao vivo para o visitante: consulta pelo link a cada 5 s, sem login. */
export function SharedView({ token, initial }: { token: string; initial: SharedIncubator }) {
  const [data, setData] = useState(initial);
  const [revoked, setRevoked] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [lastSync, setLastSync] = useState(() => Date.now());
  const busy = useRef(false);

  const refetch = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const { data: fresh, error } = await createClient().rpc("shared_incubator", { p_token: token });
      if (error) return;
      if (!fresh) setRevoked(true);
      else {
        setData(fresh as SharedIncubator);
        setLastSync(Date.now());
      }
    } finally {
      busy.current = false;
    }
  }, [token]);

  useEffect(() => {
    const poll = setInterval(() => void refetch(), POLL_MS);
    const clock = setInterval(() => setNow(Date.now()), 5_000);
    const onFocus = () => void refetch();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
      window.removeEventListener("focus", onFocus);
    };
  }, [refetch]);

  if (revoked) {
    return (
      <Card>
        <CardBody className="flex flex-col items-center gap-2 py-10 text-center">
          <Link2Off aria-hidden className="size-8 text-ink-400" />
          <h2 className="text-lg font-bold">Este link foi desativado</h2>
          <p className="max-w-sm text-sm text-text-muted">
            Quem compartilhou a chocadeira encerrou o acesso ou o prazo terminou. Peça um novo link, se precisar.
          </p>
        </CardBody>
      </Card>
    );
  }

  const device = data.device as Device | null;
  const settings = data.settings as AlarmSettings | null;
  // O visitante só recebe alarmes ativos; completa os campos que o painel espera
  const alarms: Alarm[] = data.alarms.map((a) => ({
    ...a,
    organization_id: "",
    incubator_id: "",
    device_id: null,
    resolved_at: null,
    acknowledged_by: null,
    resolution_note: null,
  }));

  const batchCard = data.batch ? <SharedBatchCard batch={data.batch} /> : null;

  if (!device) {
    return (
      <div className="space-y-6">
        {batchCard}
        <Card>
          <CardBody className="py-10 text-center text-sm text-text-muted">
            Esta chocadeira ainda não tem um dispositivo de medição ligado.
          </CardBody>
        </Card>
      </div>
    );
  }

  const state = connectionState(device, settings, now);
  const stale = state !== "online";
  const tMin = num(settings?.temp_min_c);
  const tMax = num(settings?.temp_max_c);
  const hMin = num(settings?.humidity_min_pct);
  const hMax = num(settings?.humidity_max_pct);
  const temp = num(device.last_temperature_c);
  const hum = num(device.last_humidity_pct);
  const neverReported = !device.last_measured_at;

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <LiveStatus realtime={false} lastSync={lastSync} now={now} />
          <p className="inline-flex items-center gap-1.5 text-xs text-text-muted">
            <Eye aria-hidden className="size-3.5" />
            Somente leitura
          </p>
        </div>

        {neverReported && (
          <p className="rounded-lg border border-dashed border-border-strong px-4 py-3 text-sm text-text-muted">
            A chocadeira ainda não enviou leituras.
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            title="Temperatura"
            icon={ThermometerSun}
            value={formatTemp(temp)}
            unit="°C"
            status={neverReported ? "nodata" : rangeStatus(temp, tMin, tMax)}
            severity="critical"
            min={tMin}
            max={tMax}
            rangeText={tMin !== null ? `${formatRange(tMin, tMax)} °C` : "não definida"}
            scale={[35, 40]}
            current={temp}
            stale={stale}
            seriesColor="var(--color-series-temperature)"
          />
          <MetricCard
            title="Umidade relativa"
            icon={Waves}
            value={formatPct(hum)}
            unit="%"
            status={neverReported ? "nodata" : rangeStatus(hum, hMin, hMax)}
            severity="warning"
            min={hMin}
            max={hMax}
            rangeText={hMin !== null ? `${formatPct(hMin)} a ${formatPct(hMax)}%` : "não definida"}
            scale={[20, 90]}
            current={hum}
            stale={stale}
            seriesColor="var(--color-series-humidity)"
          />
          <WaterCard level={device.last_water_level_pct} min={settings?.water_min_pct ?? 20} stale={stale} />
          <ConnectivityCard device={device} state={state} now={now} />
        </div>

        {alarms.length > 0 && (
          <section aria-label="Alarmes ativos">
            <h2 className="mb-2 text-sm font-semibold text-text">Alarmes ativos ({alarms.length})</h2>
            <ul className="space-y-2">
              {alarms.map((a) => (
                <AlarmItem key={a.id} alarm={a} now={now} canAcknowledge={false} />
              ))}
            </ul>
          </section>
        )}
      </div>

      {batchCard}

      <Card>
        <CardHeader
          icon={<LineChart aria-hidden className="size-5" />}
          title="Histórico"
          description="Médias por intervalo, com a faixa ideal destacada."
        />
        <HistoryCharts incubatorId="visitante" settings={settings} shareToken={token} />
      </Card>

      {settings && (
        <Card>
          <CardHeader icon={<SlidersHorizontal aria-hidden className="size-5" />} title="Faixas ideais desta chocadeira" />
          <CardBody>
            <dl className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-cream-100 px-4 py-3">
                <dt className="text-xs text-text-muted">Temperatura</dt>
                <dd className="font-bold">{formatRange(settings.temp_min_c, settings.temp_max_c)} °C</dd>
              </div>
              <div className="rounded-lg bg-cream-100 px-4 py-3">
                <dt className="text-xs text-text-muted">Umidade</dt>
                <dd className="font-bold">
                  {formatPct(settings.humidity_min_pct)} a {formatPct(settings.humidity_max_pct)}%
                </dd>
              </div>
              <div className="rounded-lg bg-cream-100 px-4 py-3">
                <dt className="text-xs text-text-muted">Água mínima</dt>
                <dd className="font-bold">{settings.water_min_pct}%</dd>
              </div>
            </dl>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
