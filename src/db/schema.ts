import { relations } from 'drizzle-orm';
import { pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const partSpecs = pgTable('part_specs', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  summary: text('summary').notNull(),
  dimensionsText: text('dimensions_text').notNull(),
  specJson: text('spec_json').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  partSpecs: many(partSpecs),
}));

export const partSpecsRelations = relations(partSpecs, ({ one }) => ({
  user: one(users, {
    fields: [partSpecs.userUid],
    references: [users.uid],
  }),
}));
