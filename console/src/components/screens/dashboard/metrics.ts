// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import type { TrafficBucket } from "../../../types";

export function errorCount(bucket: TrafficBucket): number {
  return bucket.errors4xx + bucket.errors5xx;
}

export function formatClock(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatDateTime(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    day: "2-digit",
    month: "2-digit",
  }).format(date);
}

export function statusClass(status: number): "success" | "client" | "server" {
  if (status >= 500) return "server";
  if (status >= 400) return "client";
  return "success";
}

export interface TimeAgoStrings {
  justNow: string;
  minutesAgo: string;
  hoursAgo: string;
  daysAgo: string;
}

export function timeAgo(iso: string, now: number, s: TimeAgoStrings): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "—";
  const minutes = Math.floor(Math.max(0, now - then) / 60_000);
  if (minutes < 1) return s.justNow;
  if (minutes < 60) return s.minutesAgo.replace("{n}", String(minutes));
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return s.hoursAgo.replace("{n}", String(hours));
  const days = Math.floor(hours / 24);
  return s.daysAgo.replace("{n}", String(days));
}
