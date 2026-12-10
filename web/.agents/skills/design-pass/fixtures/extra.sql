UPDATE meetings SET calendar_event_id = 'design-live' WHERE title = 'Design review: onboarding flow' AND id LIKE '5eed%';
INSERT INTO folders (id, org_id, owner_user_id, space, name, default_template_id) VALUES ('5eed0000-0000-4000-8000-000000009901', 'dev-org', 'dev-user', 'private', 'Board meetings', NULL);
INSERT INTO folders (id, org_id, owner_user_id, space, name, default_template_id) VALUES ('5eed0000-0000-4000-8000-000000009902', 'dev-org', 'dev-user', 'team', 'Customer escalations and renewals: EMEA enterprise accounts', 'customer-call');
INSERT INTO meetings (id, org_id, owner_user_id, owner_email, title, starts_at, ends_at, attendees, template_id, status, visibility, created_at, updated_at) VALUES ('5eed0000-0000-4000-8000-000000009910', 'dev-org', 'dev-user', 'dev@everyapp.localhost', 'Quarterly business review with Initech Global Procurement, Legal and the regional customer success leads', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day', '-3 hours'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day', '-2 hours'), '[{"email":"dev@everyapp.localhost","name":"Jordan Avery","self":true},{"email":"bill@initech.example","name":"Bill Lumbergh-Hernández","self":false},{"email":"peter@initech.example","name":"Peter Gibbons","self":false},{"email":"legal-team-distribution-list@initech.example","name":null,"self":false}]', 'customer-call', 'done', 'private', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day'));
INSERT INTO notes (meeting_id, markdown, model, generated_at) VALUES ('5eed0000-0000-4000-8000-000000009910', '## About them
Initech Global: procurement, legal and three regional customer success leads joined.

## Needs and pain points
- Procurement wants a single invoice across the 14 regional entities instead of one per entity.
- Legal needs the data processing addendum signed before https://initech.example/vendor-onboarding/security-review-portal/requests/2026-Q4 closes.

## Next steps
- [x] me: send the updated DPA
- [ ] Bill: confirm the consolidated invoicing contact', 'gpt-6-luna', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day', '-2 hours'));
INSERT INTO meeting_folders (meeting_id, folder_id, added_by, added_at) VALUES ('5eed0000-0000-4000-8000-000000009910', '5eed0000-0000-4000-8000-000000009902', 'dev-user', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day'));
INSERT INTO meetings (id, org_id, owner_user_id, owner_email, title, starts_at, ends_at, attendees, template_id, status, visibility, created_at, updated_at) VALUES ('5eed0000-0000-4000-8000-000000009911', 'dev-org', 'dev-user', 'dev@everyapp.localhost', 'Pricing page copy review', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-50 minutes'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 minutes'), '[{"email":"dev@everyapp.localhost","name":"Jordan Avery","self":true},{"email":"priya@example.com","name":"Priya Raman","self":false}]', 'general', 'processing', 'private', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-50 minutes'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 minutes'));
INSERT INTO transcript_segments (id, meeting_id, seq, started_ms, ended_ms, speaker, text) VALUES ('5eed0000-0000-4000-8000-000000009920', '5eed0000-0000-4000-8000-000000009911', 0, 0, 4000, 'me', 'Let''s go through the pricing page top to bottom.');
INSERT INTO transcript_segments (id, meeting_id, seq, started_ms, ended_ms, speaker, text) VALUES ('5eed0000-0000-4000-8000-000000009921', '5eed0000-0000-4000-8000-000000009911', 1, 4400, 9000, 'them', 'The headline promises too much. I''d say what it does, not how it feels.');
INSERT INTO share_links (id, meeting_id, created_by) VALUES ('5eedyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy', '5eed0000-0000-4000-8000-000000000042', 'dev-user');
