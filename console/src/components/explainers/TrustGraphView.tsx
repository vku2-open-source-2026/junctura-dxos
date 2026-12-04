// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// Round-node trust map. Layout never changes on selection: the chosen node grows,
// its connections stay bright, everything else fades, and a detail card opens.
import React, { useRef, useState } from "react";
import { X } from "lucide-react";
import type { TrustGraph, TrustGraphEdge, TrustGraphNode, TrustGrantState } from "../../types";
import { useI18n } from "../../locales/i18n";
import { Button } from "../common/Button";
import { TRUST_GRAPH_STRINGS } from "./trustGraph.i18n";

const W = 680;
const R = 30;
const STATES: TrustGrantState[] = ["active", "pending", "expired", "revoked"];
export const EDGE_COLOR: Record<TrustGrantState, string> = {
  active: "#0F9F8F",
  pending: "#D08A1C",
  expired: "#94A3B8",
  revoked: "#DC2626",
};
const NODE_FILL = ["#E5F0F3", "#E6F5F3", "#FBF4EE", "#EDEFF6", "#F7ECE8", "#E4F2F0", "#F1EFE6", "#EEF1F2"];
const SOON_MS = 7 * 86_400_000;
const STATE_RANK: Record<TrustGrantState, number> = { active: 0, pending: 1, expired: 2, revoked: 3 };
const IDLE_PER_ROW = 8;
const IDLE_ROW_H = 100;
const ZONE_GAP = 12;
const ZONE_TITLE_H = 34;

/** A region of the map. Regions never overlap: each one owns a horizontal band of the canvas. */
export interface Zone {
  key: string;
  idle: boolean;
  nodes: TrustGraphNode[];
  y: number;
  h: number;
}

/**
 * Splits the applications into bands: one per group of applications joined (directly or through
 * others) by the visible connections, largest first, then one band for the unconnected ones.
 */
export function buildZones(nodes: TrustGraphNode[], pairs: Array<{ provider: string; consumer: string }>): Zone[] {
  const parent = new Map(nodes.map((n) => [n.appId, n.appId]));
  const find = (id: string): string => {
    let root = id;
    while (parent.get(root) !== root) root = parent.get(root) as string;
    parent.set(id, root);
    return root;
  };
  const linkedIds = new Set<string>();
  for (const p of pairs) {
    if (!parent.has(p.provider) || !parent.has(p.consumer)) continue;
    linkedIds.add(p.provider);
    linkedIds.add(p.consumer);
    parent.set(find(p.provider), find(p.consumer));
  }
  const groups = new Map<string, TrustGraphNode[]>();
  for (const n of nodes) if (linkedIds.has(n.appId)) groups.set(find(n.appId), [...(groups.get(find(n.appId)) ?? []), n]);
  const idleNodes = nodes.filter((n) => !linkedIds.has(n.appId));
  const bands = [...groups.values()].sort((a, b) => b.length - a.length || a[0].displayName.localeCompare(b[0].displayName));
  const zones: Zone[] = [];
  let y = 0;
  bands.forEach((group, i) => {
    const h = group.length === 1 ? 160 : group.length <= 3 ? 250 : group.length <= 6 ? 350 : 440;
    zones.push({ key: `group-${i}`, idle: false, nodes: group, y, h });
    y += h + ZONE_GAP;
  });
  if (idleNodes.length) {
    const h = ZONE_TITLE_H + 24 + Math.ceil(idleNodes.length / IDLE_PER_ROW) * IDLE_ROW_H;
    zones.push({ key: "idle", idle: true, nodes: idleNodes, y, h });
  }
  return zones;
}

function defaultSpot(zone: Zone, index: number): { x: number; y: number } {
  const n = zone.nodes.length;
  if (zone.idle) {
    const inRow = Math.min(IDLE_PER_ROW, n - Math.floor(index / IDLE_PER_ROW) * IDLE_PER_ROW);
    return { x: (W * ((index % IDLE_PER_ROW) + 1)) / (inRow + 1), y: zone.y + ZONE_TITLE_H + 40 + Math.floor(index / IDLE_PER_ROW) * IDLE_ROW_H };
  }
  const cy = zone.y + ZONE_TITLE_H + (zone.h - ZONE_TITLE_H - 44) / 2;
  if (n === 1) return { x: W / 2, y: cy };
  if (n === 2) return { x: W / 2 + (index === 0 ? -170 : 170), y: cy };
  const a = -Math.PI / 2 + (2 * Math.PI * index) / n;
  return { x: W / 2 + 230 * Math.cos(a), y: cy + (zone.h - ZONE_TITLE_H - 120) / 2 * Math.sin(a) };
}

function clampToZone(zone: Zone, p: { x: number; y: number }): { x: number; y: number } {
  return {
    x: Math.min(W - R - 14, Math.max(R + 14, p.x)),
    y: Math.min(zone.y + zone.h - R - 40, Math.max(zone.y + ZONE_TITLE_H + R, p.y)),
  };
}

/** All visible grants between one provider and one consumer, drawn as one arrow. */
interface Pair {
  key: string;
  provider: string;
  consumer: string;
  grants: TrustGraphEdge[];
  state: TrustGrantState;
}

export function groupPairs(edges: TrustGraphEdge[]): Pair[] {
  const byKey = new Map<string, Pair>();
  for (const e of edges) {
    const key = `${e.providerAppId}>${e.consumerAppId}`;
    const pair = byKey.get(key) ?? { key, provider: e.providerAppId, consumer: e.consumerAppId, grants: [], state: e.state };
    pair.grants.push(e);
    byKey.set(key, pair);
  }
  return [...byKey.values()].map((pair) => {
    const grants = [...pair.grants].sort((a, b) => STATE_RANK[a.state] - STATE_RANK[b.state]);
    return { ...pair, grants, state: grants[0].state };
  });
}

function curve(from: { x: number; y: number }, to: { x: number; y: number }, lane: number, rTo: number) {
  const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1;
  const bend = 26 + lane * 22;
  const cx = (from.x + to.x) / 2 + (-dy / len) * bend;
  const cy = (from.y + to.y) / 2 + (dx / len) * bend;
  const trim = (px: number, py: number, by: number) => {
    const l = Math.hypot(cx - px, cy - py) || 1;
    return { x: px + ((cx - px) / l) * by, y: py + ((cy - py) / l) * by };
  };
  const s = trim(from.x, from.y, R + 2);
  const e = trim(to.x, to.y, rTo + 8);
  return { d: `M ${s.x} ${s.y} Q ${cx} ${cy} ${e.x} ${e.y}`, mx: (s.x + 2 * cx + e.x) / 4, my: (s.y + 2 * cy + e.y) / 4 };
}

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0]?.toUpperCase() ?? "").join("");
const shortName = (n: string) => ([...n].length > 20 ? [...n].slice(0, 19).join("") + "…" : n);

type Selection = { kind: "node"; id: string } | { kind: "edge"; id: string } | { kind: "pair"; id: string } | null;

interface Props {
  graph: TrustGraph;
  canRevoke?: boolean;
  onRevoke?: (edge: TrustGraphEdge, reason: string) => Promise<void> | void;
  now?: number;
}

export const TrustGraphView: React.FC<Props> = ({ graph, canRevoke = false, onRevoke, now = Date.now() }) => {
  const { language } = useI18n();
  const s = TRUST_GRAPH_STRINGS[language];
  const canRevokeEdge = canRevoke && graph.readOnly !== true;
  const [filter, setFilter] = useState<TrustGrantState | "all">(() => (graph.edges.some((e) => e.state === "active") ? "active" : "all"));
  const [sel, setSel] = useState<Selection>(null);
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const known = new Set(graph.nodes.map((n) => n.appId));
  const edges = graph.edges.filter((e) => (filter === "all" || e.state === filter) && known.has(e.providerAppId) && known.has(e.consumerAppId));
  const pairs = groupPairs(edges);
  const zones = buildZones(graph.nodes, pairs);
  const height = zones.length ? zones[zones.length - 1].y + zones[zones.length - 1].h + 8 : 120;
  const [moved, setMoved] = useState<Record<string, { x: number; y: number }>>({});
  const [dragId, setDragId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; x: number; y: number; travelled: boolean } | null>(null);
  const suppressClick = useRef(false);
  const pos = (() => {
    const map = new Map<string, { x: number; y: number; color: string }>();
    const colorOf = (id: string) => NODE_FILL[Math.max(0, graph.nodes.findIndex((n) => n.appId === id)) % NODE_FILL.length];
    for (const zone of zones) {
      zone.nodes.forEach((n, i) => {
        const spot = moved[n.appId] ? clampToZone(zone, moved[n.appId]) : defaultSpot(zone, i);
        map.set(n.appId, { ...spot, color: colorOf(n.appId) });
      });
    }
    return map;
  })();
  const zoneOf = (id: string) => zones.find((z) => z.nodes.some((n) => n.appId === id));
  const toSvg = (ev: React.PointerEvent) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return null;
    return { x: ((ev.clientX - box.left) * W) / box.width, y: ((ev.clientY - box.top) * height) / box.height };
  };
  const nodeDown = (id: string) => (ev: React.PointerEvent) => {
    drag.current = { id, x: ev.clientX, y: ev.clientY, travelled: false };
    ev.currentTarget.setPointerCapture?.(ev.pointerId);
  };
  const nodeMove = (ev: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.travelled && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 5) return;
    d.travelled = true;
    setDragId(d.id);
    const point = toSvg(ev);
    const zone = zoneOf(d.id);
    if (point && zone) setMoved((cur) => ({ ...cur, [d.id]: clampToZone(zone, point) }));
  };
  const nodeUp = (ev: React.PointerEvent) => {
    if (drag.current?.travelled) suppressClick.current = true;
    drag.current = null;
    setDragId(null);
    ev.currentTarget.releasePointerCapture?.(ev.pointerId);
  };
  const nudge = (id: string, dx: number, dy: number) => {
    const zone = zoneOf(id);
    const here = pos.get(id);
    if (zone && here) setMoved((cur) => ({ ...cur, [id]: clampToZone(zone, { x: here.x + dx, y: here.y + dy }) }));
  };
  const name = (id: string) => graph.nodes.find((n) => n.appId === id)?.displayName ?? "—";

  const selNode = sel?.kind === "node" ? sel.id : null;
  const selEdge = sel?.kind === "edge" ? graph.edges.find((e) => e.grantId === sel.id) ?? null : null;
  const selPair = sel?.kind === "pair" ? pairs.find((p) => p.key === sel.id) ?? null : null;
  const pairOn = (p: Pair) => (selEdge !== null && p.grants.some((g) => g.grantId === selEdge.grantId)) || selPair?.key === p.key;
  const pairLit = (p: Pair) => sel === null || (selNode !== null && (p.provider === selNode || p.consumer === selNode)) || pairOn(p);
  const nodeLit = (id: string) =>
    sel === null || selNode === id || (selEdge !== null && (selEdge.providerAppId === id || selEdge.consumerAppId === id)) ||
    (selPair !== null && (selPair.provider === id || selPair.consumer === id)) ||
    (selNode !== null && pairs.some((p) => pairLit(p) && (p.provider === id || p.consumer === id)));
  const soon = (e: TrustGraphEdge) => e.state === "active" && Date.parse(e.expiresAt) - now < SOON_MS;
  const fmt = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString(language === "vi" ? "vi-VN" : "en-GB", { dateStyle: "medium" }) : "—";
  const rel = (iso: string) => {
    const days = Math.round((Date.parse(iso) - now) / 86_400_000);
    return new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(days, "day");
  };
  const pick = (next: Selection) => {
    setSel((cur) => (cur && next && cur.kind === next.kind && cur.id === next.id ? null : next));
    setConfirming(false);
    setReason("");
  };
  const keyPick = (next: Selection) => (ev: React.KeyboardEvent) => {
    if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); pick(next); }
  };

  if (graph.nodes.length === 0) return <p className="py-10 text-center text-sm text-slate-500">{s.empty}</p>;

  return (
    <div>
      <p className="mb-1 text-base text-slate-600 dark:text-slate-300">{s.desc}</p>
      <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{s.dragHint}</p>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={s.status}>
        {(["all", ...STATES] as const).map((st) => (
          <button key={st} type="button" aria-pressed={filter === st} onClick={() => setFilter(st)}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm ${filter === st
              ? "border-slate-800 bg-slate-800 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
              : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"}`}>
            {st !== "all" && <span className="h-2.5 w-2.5 rounded-full" style={{ background: EDGE_COLOR[st] }} />}
            {st === "all" ? s.all : s.state[st]} · {st === "all" ? graph.edges.length : graph.edges.filter((e) => e.state === st).length}
          </button>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="overflow-hidden rounded-md border border-slate-200 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-900/40">
        <svg ref={svgRef} viewBox={`0 0 ${W} ${height}`} className="block h-auto w-full touch-none" role="img" aria-label={s.diagram(graph.nodes.length, graph.edges.length)}
          onClick={(ev) => { if (ev.target === ev.currentTarget) pick(null); }}>
          <defs>
            {STATES.map((st) => (
              <marker key={st} id={`tg-arrow-${st}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10z" fill={EDGE_COLOR[st]} />
              </marker>
            ))}
          </defs>
          {pairs.length === 0 && (
            <text x={W / 2} y={16} textAnchor="middle" fontSize="13" className="fill-slate-500">{s.noneInFilter}</text>
          )}
          {zones.map((zone, i) => (
            <g key={zone.key} data-testid={`tg-zone-${zone.key}`}>
              <rect x={8} y={zone.y + 2} width={W - 16} height={zone.h - 4} rx={12} fill={zone.idle ? "transparent" : "#FFFFFF"} fillOpacity={0.55}
                stroke="#CBD5E1" strokeDasharray={zone.idle ? "4 4" : undefined} />
              <text x={22} y={zone.y + 24} fontSize="14" fontWeight="600" className="fill-slate-600 dark:fill-slate-300">
                {zone.idle ? s.idle(zone.nodes.length) : s.zoneLabel(i + 1, zone.nodes.length)}
              </text>
            </g>
          ))}
          {pairs.map((pr) => {
            const lead = pr.grants[0];
            const multi = pr.grants.length > 1;
            const target = selNode === pr.consumer ? R * 1.25 : R;
            const p = curve(pos.get(pr.provider)!, pos.get(pr.consumer)!, 0, target);
            const on = pairOn(pr);
            const pick1 = multi ? { kind: "pair" as const, id: pr.key } : { kind: "edge" as const, id: lead.grantId };
            return (
              <g key={pr.key} data-testid={multi ? `tg-pair-${pr.key}` : `tg-edge-${lead.grantId}`} role="button" tabIndex={0}
                aria-label={`${s.arrow(name(pr.provider), name(pr.consumer))} ${multi ? s.pairCount(pr.grants.length) : lead.title ?? ""} — ${s.state[pr.state]}`}
                className="cursor-pointer outline-none" onClick={() => pick(pick1)}
                onKeyDown={keyPick(pick1)}
                style={{ opacity: pairLit(pr) ? 1 : 0.12, transition: "opacity 200ms" }}>
                <title>{`${s.arrow(name(pr.provider), name(pr.consumer))}: ${multi ? s.pairCount(pr.grants.length) : lead.title ?? ""}`}</title>
                <path d={p.d} fill="none" stroke="transparent" strokeWidth={16} />
                <path d={p.d} fill="none" stroke={EDGE_COLOR[pr.state]} strokeWidth={on ? 4.5 : 2.5}
                  strokeDasharray={pr.state === "revoked" ? "6 5" : pr.state === "pending" ? "2 5" : undefined}
                  markerEnd={`url(#tg-arrow-${pr.state})`} style={{ transition: "stroke-width 200ms" }} />
                {pr.state === "active" && !reduced && (
                  <circle r={3.5} fill={EDGE_COLOR.active}>
                    <animateMotion dur="2.6s" repeatCount="indefinite" path={p.d} />
                  </circle>
                )}
                {multi && (
                  <g>
                    <circle cx={p.mx} cy={p.my} r={11} fill={EDGE_COLOR[pr.state]} stroke="#fff" strokeWidth={1.5} />
                    <text x={p.mx} y={p.my + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">{pr.grants.length}</text>
                  </g>
                )}
                {!multi && soon(lead) && !on && <circle cx={p.mx} cy={p.my} r={5} fill="#D08A1C" stroke="#fff" strokeWidth={1.5}><title>{s.soon}</title></circle>}
                {!multi && on && lead.title && (
                  <text x={p.mx} y={p.my - 7} textAnchor="middle" fontSize="14" fontWeight="600"
                    className="fill-slate-700 stroke-slate-50 dark:fill-slate-100 dark:stroke-slate-900" style={{ paintOrder: "stroke", strokeWidth: 4 }}>
                    {lead.title}
                  </text>
                )}
              </g>
            );
          })}
          {graph.nodes.map((n) => {
            const p = pos.get(n.appId)!;
            const big = selNode === n.appId;
            const lit = nodeLit(n.appId);
            return (
              <g key={n.appId} data-testid={`tg-node-${n.appId}`} role="button" tabIndex={0} aria-pressed={big}
                aria-label={`${n.displayName} — ${s.appState[n.state] ?? n.state}`}
                className="cursor-grab outline-none active:cursor-grabbing"
                onPointerDown={nodeDown(n.appId)} onPointerMove={nodeMove} onPointerUp={nodeUp} onPointerCancel={nodeUp}
                onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } pick({ kind: "node", id: n.appId }); }}
                onKeyDown={(ev) => {
                  const step = ev.shiftKey ? 12 : 0;
                  if (step && ev.key.startsWith("Arrow")) {
                    ev.preventDefault();
                    nudge(n.appId, ev.key === "ArrowLeft" ? -step : ev.key === "ArrowRight" ? step : 0, ev.key === "ArrowUp" ? -step : ev.key === "ArrowDown" ? step : 0);
                  } else keyPick({ kind: "node", id: n.appId })(ev);
                }}
                style={{ opacity: lit ? 1 : 0.35, transition: "opacity 200ms" }}>
                <title>{n.displayName}</title>
                <g style={{ transform: `translate(${p.x}px, ${p.y}px) scale(${big ? 1.25 : 1})`, transition: dragId === n.appId ? "none" : "transform 220ms ease-out" }}>
                  {big && <circle r={R + 8} fill="none" stroke="#0F9F8F" strokeOpacity={0.35} strokeWidth={6} />}
                  <circle r={R} fill={p.color} stroke={big ? "#0F9F8F" : n.state === "active" ? "#64748B" : "#D08A1C"}
                    strokeWidth={big ? 3 : 1.5} strokeDasharray={n.state === "active" ? undefined : "4 3"} />
                  <text y={5} textAnchor="middle" fontSize="15" fontWeight="700" fill="#1E293B">{initials(n.displayName)}</text>
                </g>
                <text x={p.x} y={p.y + (big ? R * 1.25 : R) + 18} textAnchor="middle" fontSize="15" fontWeight="600"
                  className="fill-slate-700 stroke-slate-50 dark:fill-slate-100 dark:stroke-slate-900"
                  style={{ paintOrder: "stroke", strokeWidth: 4 }}>{shortName(n.displayName)}</text>
              </g>
            );
          })}
        </svg>
      </div>

        {sel ? (
          <aside aria-live="polite"
            className="relative max-h-[420px] overflow-y-auto rounded-md border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <button type="button" onClick={() => pick(null)} aria-label={s.close}
              className="absolute right-2 top-2 rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
              <X className="h-4 w-4" />
            </button>
            {selNode && (() => {
              const node = graph.nodes.find((x) => x.appId === selNode)!;
              const out = graph.edges.filter((e) => e.providerAppId === selNode);
              const inc = graph.edges.filter((e) => e.consumerAppId === selNode);
              return (
                <div className="space-y-3 text-sm">
                  <p className="text-xs uppercase tracking-wide text-slate-500">{s.appCard}</p>
                  <p className="pr-6 text-lg font-semibold text-slate-900 dark:text-slate-100">{node.displayName}</p>
                  <p className="text-slate-600 dark:text-slate-300">{s.appState[node.state] ?? node.state}</p>
                  <ul className="space-y-1 text-slate-700 dark:text-slate-200">
                    <li>{s.provides(out.length)}</li>
                    <li>{s.uses(inc.length)}</li>
                  </ul>
                  <p className="font-medium text-slate-800 dark:text-slate-100">{s.connections}</p>
                  {out.length + inc.length === 0 ? <p className="text-slate-500">{s.noConnections}</p> : (
                    <ul className="space-y-1.5">
                      {[...out, ...inc].map((e) => (
                        <li key={e.grantId}>
                          <button type="button" onClick={() => pick({ kind: "edge", id: e.grantId })}
                            className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-left hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                            <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: EDGE_COLOR[e.state] }} />
                            {e.title ?? "—"}
                            <span className="block text-xs text-slate-500">{s.arrow(name(e.providerAppId), name(e.consumerAppId))}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })()}
            {selPair && (
              <div className="space-y-3 text-sm">
                <p className="text-xs uppercase tracking-wide text-slate-500">{s.pairCard}</p>
                <p className="pr-6 text-lg font-semibold text-slate-900 dark:text-slate-100">{s.pairCount(selPair.grants.length)}</p>
                <p className="text-slate-700 dark:text-slate-200">{name(selPair.provider)} → {name(selPair.consumer)}</p>
                <ul className="space-y-1.5">
                  {selPair.grants.map((e) => (
                    <li key={e.grantId}>
                      <button type="button" onClick={() => pick({ kind: "edge", id: e.grantId })}
                        className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-left hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                        <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: EDGE_COLOR[e.state] }} />
                        {e.title ?? "—"}
                        <span className="block text-xs text-slate-500">{s.state[e.state]}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {selEdge && (
              <div className="space-y-3 text-sm">
                <p className="text-xs uppercase tracking-wide text-slate-500">{s.edgeCard}</p>
                <p className="pr-6 text-lg font-semibold text-slate-900 dark:text-slate-100">{selEdge.title ?? "—"}</p>
                <p className="text-slate-700 dark:text-slate-200">{s.arrow(name(selEdge.providerAppId), name(selEdge.consumerAppId))}</p>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
                  <dt className="text-slate-500">{s.status}</dt>
                  <dd><span className="font-medium" style={{ color: EDGE_COLOR[selEdge.state] }}>{s.state[selEdge.state]}</span>
                    {soon(selEdge) && <span className="ml-1 text-amber-700 dark:text-amber-300">· {s.soon}</span>}</dd>
                  <dt className="text-slate-500">{s.can}</dt>
                  <dd>{selEdge.operations.map((o) => s.op[o] ?? o).join(", ")}</dd>
                  <dt className="text-slate-500">{s.activated}</dt><dd>{fmt(selEdge.activatedAt)}</dd>
                  <dt className="text-slate-500">{s.expires}</dt><dd>{fmt(selEdge.expiresAt)} ({rel(selEdge.expiresAt)})</dd>
                  {selEdge.revokedAt && (<><dt className="text-slate-500">{s.revokedAt}</dt><dd>{fmt(selEdge.revokedAt)}</dd></>)}
                </dl>
                {canRevokeEdge && onRevoke && (selEdge.state === "active" || selEdge.state === "pending") && (
                  confirming ? (
                    <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700">
                      <label htmlFor="tg-reason" className="block text-sm font-medium">{s.reason}</label>
                      <input id="tg-reason" value={reason} maxLength={512} placeholder={s.reasonPh} onChange={(e) => setReason(e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-800" />
                      <div className="flex gap-2">
                        <Button size="sm" variant="destructive" disabled={!reason.trim()}
                          onClick={async () => { await onRevoke(selEdge, reason.trim()); setConfirming(false); setReason(""); }}>{s.confirm}</Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>{s.cancel}</Button>
                      </div>
                    </div>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>{s.revoke}</Button>
                  )
                )}
              </div>
            )}
          </aside>
        ) : (
          <p className="flex items-center justify-center rounded-md border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">{s.hint}</p>
        )}
      </div>
    </div>
  );
};

export default TrustGraphView;
