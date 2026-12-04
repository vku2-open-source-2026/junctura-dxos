// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Minus, Network, Plus } from "lucide-react";
import { useI18n } from "../../../locales/i18n";
import { Button } from "../../common/Button";
import "./orgTree.css";

export interface OrgNode {
  id: string;
  name: string;
  unit?: { id: string; typeName?: string };
  children: OrgNode[];
}

export interface UnitCount {
  members: number | null;
  apps: number | null;
}

const CARD_WIDTH = 224;
const CARD_HEIGHT = 104;
const ROOT_HEIGHT = 60;
const COLUMN_GAP = 24;
const ROW_GAP = 44;
const ROW_WIDTH = 8 * CARD_WIDTH + 7 * COLUMN_GAP;
const PADDING = 20;
const ZOOM_STEP = 25;
const MIN_ZOOM = 50;
const MAX_ZOOM = 175;

function layout(root: OrgNode) {
  interface Branch {
    node: OrgNode;
    width: number;
    height: number;
    rows: { items: Branch[]; width: number; height: number }[];
  }

  function measure(node: OrgNode): Branch {
    const rows: Branch["rows"] = [];
    let width = CARD_WIDTH;
    let height = node.unit ? CARD_HEIGHT : ROOT_HEIGHT;
    for (const child of node.children) {
      const branch = measure(child);
      let row = rows.at(-1);
      if (!row || row.width + COLUMN_GAP + branch.width > ROW_WIDTH) {
        row = { items: [], width: 0, height: 0 };
        rows.push(row);
      }
      row.width += (row.items.length ? COLUMN_GAP : 0) + branch.width;
      row.items.push(branch);
      row.height = Math.max(row.height, branch.height);
    }
    // Keep a gutter outside the child branches for the connector between wrapped rows.
    const gutters = rows.length > 1 ? 2 * COLUMN_GAP : 0;
    for (const row of rows) {
      width = Math.max(width, row.width + gutters);
      height += ROW_GAP + row.height;
    }
    return { node, width, height, rows };
  }

  const nodes: { node: OrgNode; parent?: OrgNode; x: number; y: number; height: number }[] = [];
  const links: string[] = [];

  function place({ node, width, rows }: Branch, x: number, y: number, parent?: OrgNode) {
    const center = x + width / 2;
    const height = node.unit ? CARD_HEIGHT : ROOT_HEIGHT;
    nodes.push({ node, parent, x: center - CARD_WIDTH / 2, y, height });
    if (!rows.length) return;

    let rowTop = y + height + ROW_GAP;
    const firstBus = rowTop - ROW_GAP / 2;
    let bus = firstBus;
    const trunk = x + COLUMN_GAP / 2;
    links.push(`M ${center} ${y + height} V ${firstBus}`);
    for (const row of rows) {
      bus = rowTop - ROW_GAP / 2;
      let left = center - row.width / 2;
      const centers = row.items.map(child => {
        place(child, left, rowTop, node);
        const childCenter = left + child.width / 2;
        left += child.width + COLUMN_GAP;
        links.push(`M ${childCenter} ${bus} V ${rowTop}`);
        return childCenter;
      });
      const anchor = rows.length > 1 ? trunk : center;
      links.push(`M ${Math.min(anchor, centers[0])} ${bus} H ${Math.max(anchor, centers.at(-1)!)}`);
      rowTop += row.height + ROW_GAP;
    }
    if (rows.length > 1) {
      links.push(`M ${trunk} ${firstBus} V ${bus}`);
    }
  }

  const branch = measure(root);
  place(branch, PADDING, PADDING);
  return {
    nodes, links,
    width: 2 * PADDING + branch.width,
    height: 2 * PADDING + branch.height,
  };
}

interface Props {
  root: OrgNode;
  counts: ReadonlyMap<string, UnitCount>;
  selected: string;
  onSelect: (id: string) => void;
  presenting: boolean;
}

export function OrgTree({ root, counts, selected, onSelect, presenting }: Props) {
  const { t, language } = useI18n();
  const a = t.appAccess;
  const descriptionId = useId();
  const [zoom, setZoom] = useState(presenting ? 125 : 100);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const { nodes, links, width, height } = useMemo(() => layout(root), [root]);
  const scale = zoom / 100;
  const number = (value: number | null | undefined) => value?.toLocaleString(language) ?? "—";

  useLayoutEffect(() => {
    const target = viewport.current;
    if (target) target.scrollLeft = (target.scrollWidth - target.clientWidth) / 2;
  }, [width, scale]);

  return (
    <section className="org-tree" aria-label={a.unitTree}>
      <div className="org-tree-toolbar">
        <p className="text-sm text-[var(--muted)]">{t.orgs.dragHint}</p>
        <div className="flex gap-1.5" role="group" aria-label={a.zoomLabel}>
          <Button variant="outline" size="sm" aria-label={a.zoomOut} disabled={zoom <= MIN_ZOOM}
            onClick={() => setZoom(value => value - ZOOM_STEP)}><Minus size={16} aria-hidden="true" /></Button>
          <Button variant="outline" size="sm" aria-label={`${a.zoomReset} (${zoom}%)`}
            onClick={() => {
              setZoom(presenting ? 125 : 100);
              const target = viewport.current;
              if (target) target.scrollTo?.((target.scrollWidth - target.clientWidth) / 2, 0);
            }}>{zoom}%</Button>
          <Button variant="outline" size="sm" aria-label={a.zoomIn} disabled={zoom >= MAX_ZOOM}
            onClick={() => setZoom(value => value + ZOOM_STEP)}><Plus size={16} aria-hidden="true" /></Button>
        </div>
      </div>
      <div className="org-tree-viewport" data-dragging={dragging} data-presenting={presenting}
        ref={viewport} tabIndex={0} role="region" aria-label={t.orgs.chartAria}
        onPointerDown={event => {
          if (event.pointerType !== "mouse" || event.button !== 0 ||
            (event.target as HTMLElement).closest(".org-tree-node")) return;
          const target = event.currentTarget;
          drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: target.scrollLeft, top: target.scrollTop };
          target.setPointerCapture(event.pointerId);
          setDragging(true);
        }}
        onPointerMove={event => {
          const start = drag.current;
          if (start?.id !== event.pointerId) return;
          event.currentTarget.scrollLeft = start.left - (event.clientX - start.x);
          event.currentTarget.scrollTop = start.top - (event.clientY - start.y);
        }}
        onLostPointerCapture={() => {
          drag.current = null;
          setDragging(false);
        }}>
        <div className="org-tree-canvas" style={{ width: width * scale, height: height * scale }}>
          <div className="org-tree-sheet" style={{ width, height, transform: `scale(${scale})` }}>
            <svg className="org-tree-links" width={width} height={height} aria-hidden="true">
              {links.length > 0 && <path d={links.join(" ")} />}
            </svg>
            {nodes.map(({ node, parent, x, y, height }, index) => {
              const style = { left: x, top: y, width: CARD_WIDTH, height };
              if (!node.unit) {
                return <div key={node.id} className="org-tree-node org-tree-root" style={style}>
                  <Network size={18} aria-hidden="true" /><span className="org-tree-name">{node.name}</span>
                </div>;
              }
              const unit = node.unit;
              const count = counts.get(unit.id);
              const id = `${descriptionId}-${index}`;
              const members = (count?.members === 1 ? a.orgPersonCount : a.orgPeopleCount).replace("{n}", number(count?.members));
              const apps = (count?.apps === 1 ? a.orgAppCount : a.orgAppsCount).replace("{n}", number(count?.apps));
              return (
                <button key={node.id} type="button" className="org-tree-node org-tree-unit" style={style}
                  title={node.name} aria-label={node.name}
                  aria-describedby={parent?.unit || unit.typeName ? `${id} ${id}-counts` : `${id}-counts`}
                  aria-pressed={selected === unit.id} onClick={() => onSelect(unit.id)}>
                  {(parent?.unit || unit.typeName) && <span id={id} className={unit.typeName ? "org-tree-type" : "sr-only"}>
                    {parent?.unit && <span className="sr-only">{a.orgParent.replace("{name}", parent.name)}</span>}
                    {unit.typeName && <span title={unit.typeName}>{unit.typeName}</span>}
                  </span>}
                  <strong className="org-tree-name">{node.name}</strong>
                  <span id={`${id}-counts`} className="org-tree-counts">{members} · {apps}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
