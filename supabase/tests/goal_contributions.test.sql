\ir fixtures.sql

SELECT login('b');
INSERT INTO goals (id, couple_id, title, target_amount)
VALUES ('10000000-0000-0000-0000-000000000001', get_my_couple_id(), 'Apartamento', 1000);
CREATE TEMP TABLE ids AS SELECT '10000000-0000-0000-0000-000000000001'::uuid AS goal;

SELECT login('a');
SELECT contribute_to_goal(goal, 100, '2026-12-25') FROM ids;

SELECT login('b');
DO $$
DECLARE v_goal uuid := (SELECT goal FROM ids); v_bad numeric;
BEGIN
  ASSERT contribute_to_goal(v_goal, 50, '2026-12-25') = 150, 'os dois aportes deveriam somar 150';
  ASSERT (SELECT count(*) FROM goal_contributions) = 2, 'deveria haver 2 registros';
  ASSERT (SELECT amount FROM goal_contributions WHERE contributor_id = person('a')) = 100, 'aporte de A';
  ASSERT (SELECT amount FROM goal_contributions WHERE contributor_id = person('b')) = 50, 'aporte de B';

  FOREACH v_bad IN ARRAY ARRAY[0, -1, NULL, 'NaN']::numeric[] LOOP
    BEGIN
      PERFORM contribute_to_goal(v_goal, v_bad, '2026-12-25');
      ASSERT false, 'valor deveria ser recusado: ' || coalesce(v_bad::text, 'nulo');
    EXCEPTION WHEN raise_exception THEN
      ASSERT SQLERRM = 'invalid amount', SQLERRM;
    END;
  END LOOP;
  ASSERT (SELECT saved_amount FROM goals WHERE id = v_goal) = 150, 'recusa não deveria mudar a meta';
  ASSERT (SELECT count(*) FROM goal_contributions) = 2, 'recusa não deveria criar registro';

  PERFORM contribute_to_goal(v_goal, 100.005, '2026-12-25');
  ASSERT (SELECT count(*) FROM goal_contributions WHERE amount = 100.01) = 1, 'deveria arredondar centavos';
  ASSERT (SELECT saved_amount FROM goals WHERE id = v_goal) = 250.01, 'meta e registros deveriam bater';
END $$;

SELECT login('c');
DO $$
DECLARE v_goal uuid := (SELECT goal FROM ids);
BEGIN
  ASSERT (SELECT count(*) FROM goal_contributions) = 0, 'C não deveria ver aportes de A e B';
  BEGIN
    PERFORM contribute_to_goal(v_goal, 5, '2026-12-25');
    ASSERT false, 'C não deveria aportar na meta de B';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM = 'goal not found', SQLERRM;
  END;
  BEGIN
    INSERT INTO goal_contributions (couple_id, goal_id, contributor_id, amount, date)
    VALUES (current_setting('test.couple')::uuid, v_goal, person('c'), 1, '2026-12-25');
    ASSERT false, 'C não deveria inserir no casal de A';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO goal_contributions (couple_id, goal_id, contributor_id, amount, date)
    VALUES (get_my_couple_id(), v_goal, person('c'), 1, '2026-12-25');
    ASSERT false, 'C não deveria usar a meta de outro casal';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SELECT login('a');
DO $$
DECLARE v_goal uuid := (SELECT goal FROM ids);
BEGIN
  ASSERT (SELECT saved_amount FROM goals WHERE id = v_goal) = 250.01, 'C não deveria ter mudado a meta';
  BEGIN
    INSERT INTO goal_contributions (couple_id, goal_id, contributor_id, amount, date)
    VALUES (get_my_couple_id(), v_goal, person('b'), 1, '2026-12-25');
    ASSERT false, 'A não deveria aportar em nome de B';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    UPDATE goal_contributions SET amount = 1;
    ASSERT false, 'registros não deveriam ser alterados';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    DELETE FROM goal_contributions;
    ASSERT false, 'registros não deveriam ser apagados';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  DELETE FROM goals WHERE id = v_goal;
  ASSERT (SELECT count(*) FROM goal_contributions WHERE goal_id IS NULL) = 3,
    'excluir a meta deveria manter o histórico';
  ASSERT (SELECT count(*) FROM transactions) = 0, 'aporte não deveria criar transação';
END $$;
