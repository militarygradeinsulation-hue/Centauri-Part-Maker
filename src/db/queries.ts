import { desc, eq, and } from 'drizzle-orm';
import { db } from './index.ts';
import { partSpecs, users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email: email || 'user@example.com',
        displayName: displayName || null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: email || 'user@example.com',
          displayName: displayName || null,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user profile.', { cause: error });
  }
}

export async function getUserParts(uid: string) {
  try {
    return await db
      .select()
      .from(partSpecs)
      .where(eq(partSpecs.userUid, uid))
      .orderBy(desc(partSpecs.createdAt))
      .limit(50);
  } catch (error) {
    console.error('Database query failed in getUserParts:', error);
    throw new Error('Failed to load saved part specifications.', { cause: error });
  }
}

export async function saveUserPart(
  uid: string,
  name: string,
  summary: string,
  dimensionsText: string,
  specJson: string
) {
  try {
    const result = await db
      .insert(partSpecs)
      .values({
        userUid: uid,
        name: name.slice(0, 120),
        summary: summary.slice(0, 500),
        dimensionsText: dimensionsText.slice(0, 120),
        specJson,
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in saveUserPart:', error);
    throw new Error('Failed to save part specification to database.', { cause: error });
  }
}

export async function deleteUserPart(uid: string, partId: number) {
  try {
    await db
      .delete(partSpecs)
      .where(and(eq(partSpecs.id, partId), eq(partSpecs.userUid, uid)));
    return { deleted: true };
  } catch (error) {
    console.error('Database query failed in deleteUserPart:', error);
    throw new Error('Failed to delete saved part specification.', { cause: error });
  }
}
