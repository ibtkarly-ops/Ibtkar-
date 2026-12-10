insert into public.profiles (id, full_name, role, status) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'Admin A', 'super_admin', 'active'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', 'Customer B', 'customer', 'active'),
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc3', 'Customer C', 'customer', 'active'),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddddd4', 'Customer D', 'customer', 'active'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee5', 'Customer E', 'customer', 'suspended');
insert into public.mcp_tokens (user_id, hash) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', encode(sha256(convert_to('legacytoken', 'utf8')), 'hex'));
