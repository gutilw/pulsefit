-- AlterTable
ALTER TABLE "Reserva" ADD COLUMN     "ordem" SERIAL NOT NULL;

-- ===================================================================
-- Escrito à mão: as reservas que já existiam ganham a ordem pela hora em que foram criadas
-- (assim as filas de hoje continuam na mesma ordem), e o contador continua do maior número.
-- ===================================================================
UPDATE "Reserva" r
SET "ordem" = numerada.n
FROM (SELECT "id", row_number() OVER (ORDER BY "criadoEm", "id") AS n FROM "Reserva") AS numerada
WHERE r."id" = numerada."id";

SELECT setval(
  pg_get_serial_sequence('"Reserva"', 'ordem'),
  GREATEST((SELECT max("ordem") FROM "Reserva"), 1)
);
