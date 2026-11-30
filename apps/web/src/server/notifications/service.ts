import "server-only";
import type { NotificationType, Role } from "@prisma/client";
import { z } from "zod";
import { db } from "@/server/db";

// Length is clamped below rather than validated: an over-long generated
// summary must never make the whole notification silently disappear.
const TITLE_LIMIT = 140;
const BODY_LIMIT = 500;
const titleSchema = z.string().trim().min(1);
const bodySchema = z.string().trim().min(1);
const hrefSchema = z
  .string()
  .trim()
  .max(400)
  .refine((value) => value.startsWith("/") && !value.startsWith("//"), "Unsafe notification link.");

export interface NotifyInput {
  workspaceId: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  href?: string;
  dedupeKey?: string;
}

export interface NotificationRecord {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  href: string | null;
  readAt: Date | null;
  createdAt: Date;
}

function normalize(input: NotifyInput) {
  return {
    workspaceId: input.workspaceId,
    userId: input.userId,
    type: input.type,
    title: titleSchema.parse(input.title).slice(0, TITLE_LIMIT),
    body: bodySchema.parse(input.body).slice(0, BODY_LIMIT),
    href: input.href ? hrefSchema.parse(input.href) : null,
    dedupeKey: input.dedupeKey ?? null,
  };
}

/** Writes one in-app notification. A duplicate dedupe key is a no-op. */
export async function createNotification(input: NotifyInput): Promise<{ id: string } | null> {
  const data = normalize(input);

  if (data.dedupeKey) {
    const existing = await db.notification.findUnique({
      where: { dedupeKey: data.dedupeKey },
      select: { id: true },
    });
    if (existing) {
      return null;
    }
  }

  const created = await db.notification.create({
    data: {
      workspaceId: data.workspaceId,
      userId: data.userId,
      type: data.type,
      title: data.title,
      body: data.body,
      href: data.href,
      dedupeKey: data.dedupeKey,
    },
    select: { id: true },
  });
  return created;
}

/** Fan-out helper: one notification per recipient, deduped per recipient. */
export async function notifyUsers(
  recipients: readonly string[],
  input: Omit<NotifyInput, "userId">,
): Promise<number> {
  const unique = [...new Set(recipients)];
  const results = await Promise.all(
    unique.map((userId) =>
      createNotification({
        ...input,
        userId,
        ...(input.dedupeKey ? { dedupeKey: `${input.dedupeKey}:${userId}` } : {}),
      }).catch(() => null),
    ),
  );
  return results.filter(Boolean).length;
}

export async function resolveWorkspaceRecipients(
  workspaceId: string,
  roles?: readonly Role[],
): Promise<string[]> {
  const memberships = await db.membership.findMany({
    where: { workspaceId, ...(roles ? { role: { in: [...roles] } } : {}) },
    select: { userId: true },
  });
  return memberships.map((membership) => membership.userId);
}

/** Maps a policy/control owner address to the member who can actually sign in. */
export async function resolveMemberIdByEmail(
  workspaceId: string,
  email?: string | null,
): Promise<string | null> {
  const address = email?.trim();
  if (!address) {
    return null;
  }
  const user = await db.user.findFirst({
    where: {
      email: { equals: address, mode: "insensitive" },
      memberships: { some: { workspaceId } },
    },
    select: { id: true },
  });
  return user?.id ?? null;
}

export interface ListNotificationsInput {
  workspaceId: string;
  userId: string;
  limit?: number;
  unreadOnly?: boolean;
}

export async function listNotifications(
  input: ListNotificationsInput,
): Promise<{ items: NotificationRecord[]; unread: number }> {
  const limit = Math.min(Math.max(1, input.limit ?? 30), 100);
  const [items, unread] = await Promise.all([
    db.notification.findMany({
      where: {
        workspaceId: input.workspaceId,
        userId: input.userId,
        ...(input.unreadOnly ? { readAt: null } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        type: true,
        title: true,
        body: true,
        href: true,
        readAt: true,
        createdAt: true,
      },
    }),
    db.notification.count({
      where: { workspaceId: input.workspaceId, userId: input.userId, readAt: null },
    }),
  ]);
  return { items, unread };
}

export async function unreadNotificationCount(
  workspaceId: string,
  userId: string,
): Promise<number> {
  return db.notification.count({ where: { workspaceId, userId, readAt: null } });
}

export async function markNotificationRead(
  workspaceId: string,
  userId: string,
  notificationId: string,
): Promise<boolean> {
  const result = await db.notification.updateMany({
    where: { id: notificationId, workspaceId, userId, readAt: null },
    data: { readAt: new Date() },
  });
  return result.count > 0;
}

export async function markAllNotificationsRead(
  workspaceId: string,
  userId: string,
): Promise<number> {
  const result = await db.notification.updateMany({
    where: { workspaceId, userId, readAt: null },
    data: { readAt: new Date() },
  });
  return result.count;
}

export async function deleteNotification(
  workspaceId: string,
  userId: string,
  notificationId: string,
): Promise<boolean> {
  const result = await db.notification.deleteMany({
    where: { id: notificationId, workspaceId, userId },
  });
  return result.count > 0;
}
