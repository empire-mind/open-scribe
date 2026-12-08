CREATE TABLE `meeting_preps` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`owner_user_id` text NOT NULL,
	`owner_email` text NOT NULL,
	`calendar_event_id` text NOT NULL,
	`title` text NOT NULL,
	`starts_at` text NOT NULL,
	`attendees` text NOT NULL,
	`guest_key` text NOT NULL,
	`status` text NOT NULL,
	`content` text,
	`sources` text,
	`cost` text,
	`error` text,
	`started_at` text,
	`prepared_at` text,
	`created_at` text DEFAULT (current_timestamp) NOT NULL,
	`updated_at` text DEFAULT (current_timestamp) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `meeting_preps_owner_event` ON `meeting_preps` (`org_id`,`owner_user_id`,`calendar_event_id`);--> statement-breakpoint
CREATE TABLE `prep_research` (
	`org_id` text NOT NULL,
	`owner_user_id` text NOT NULL,
	`key` text NOT NULL,
	`data` text NOT NULL,
	`fetched_at` text NOT NULL,
	PRIMARY KEY(`org_id`, `owner_user_id`, `key`)
);
