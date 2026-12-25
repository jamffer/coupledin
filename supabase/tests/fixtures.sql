-- A e B formam um casal; C tem outro. Use login('a') para agir como cada um.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'c@example.com');

CREATE FUNCTION public.person(who text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('00000000-0000-0000-0000-00000000000' || who)::uuid
$$;
CREATE FUNCTION public.login(who text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', public.person(who)::text, false)
$$;

SET ROLE authenticated;
SELECT login('a');
SELECT create_couple('A e B');
SELECT set_config('test.couple', get_my_couple_id()::text, false);
SELECT set_config('test.invite', get_my_invite_code(), false);
SELECT login('b');
SELECT join_couple_with_invite(current_setting('test.invite'));
SELECT login('c');
SELECT create_couple('C');
