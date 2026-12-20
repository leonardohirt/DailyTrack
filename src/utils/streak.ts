import { DailyRecord, StreakStats } from '../types';

/**
 * Normaliza uma string de data YYYY-MM-DD para timestamp UTC meia-noite
 */
const parseDateToUtcMs = (dateStr: string): number => {
  const parts = dateStr.split('-');
  return Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * REGRAS DE NEGÓCIO DO STREAK:
 * 1. O streak é contado apenas por DIA ÚNICO (múltiplos registros na mesma data nunca somam mais de 1).
 * 2. Dias consecutivos somam; um dia sem registro quebra a sequência.
 * 3. Se passar um dia sem registrar, o streak atual volta para 0 (ou 1 quando o usuário registrar novamente).
 * 4. Recorde pessoal (bestStreak): armazena o maior streak contínuo da história do usuário.
 * 5. Registros retroativos válidos contam para a continuidade da sequência no dia correspondente.
 */
export function calculateStreak(
  records: DailyRecord[],
  now: Date = new Date(),
  frozenDates: string[] = []
): StreakStats {
  if (!records || records.length === 0) {
    return { currentStreak: 0, bestStreak: 0, totalDays: 0 };
  }

  // REGRA 3: Deduplicação estrita de datas (datas únicas)
  const uniqueDateTimestamps = Array.from(new Set(records.map(r => r.data)))
    .map(parseDateToUtcMs)
    .sort((a, b) => b - a); // Mais recente primeiro

  const frozenSet = new Set(frozenDates.map(parseDateToUtcMs));

  if (uniqueDateTimestamps.length === 0) {
    return { currentStreak: 0, bestStreak: 0, totalDays: 0 };
  }

  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterdayUtc = todayUtc - ONE_DAY_MS;

  let currentStreak = 0;
  const mostRecentDate = uniqueDateTimestamps[0];
  const canBridgeYesterday = frozenSet.has(yesterdayUtc);

  // REGRA 1 & 5: Streak ativo se o registro mais recente foi hoje, ontem, ou ontem congelado
  if (
    mostRecentDate === todayUtc ||
    mostRecentDate === yesterdayUtc ||
    (canBridgeYesterday && mostRecentDate === yesterdayUtc - ONE_DAY_MS)
  ) {
    currentStreak = 1;
    let expectedPreviousDay = mostRecentDate - ONE_DAY_MS;

    for (let i = 1; i < uniqueDateTimestamps.length; i++) {
      if (uniqueDateTimestamps[i] === expectedPreviousDay) {
        currentStreak++;
        expectedPreviousDay -= ONE_DAY_MS;
      } else if (frozenSet.has(expectedPreviousDay) && uniqueDateTimestamps[i] === expectedPreviousDay - ONE_DAY_MS) {
        // Freeze cobre 1 dia perdido sem somar dia extra
        expectedPreviousDay -= ONE_DAY_MS * 2;
        currentStreak++;
      } else {
        // Quebra na continuidade consecutiva
        break;
      }
    }
  } else {
    // Quebra automática: Se o último registro foi anterior a ontem, o streak atual é 0
    currentStreak = 0;
  }

  // REGRA 4: Recorde pessoal (Maior Streak Histórico)
  // Ordenar cronologicamente em ordem crescente
  const chronological = [...uniqueDateTimestamps].sort((a, b) => a - b);
  let bestStreak = 1;
  let runningStreak = 1;

  for (let i = 1; i < chronological.length; i++) {
    if (chronological[i] - chronological[i - 1] === ONE_DAY_MS) {
      runningStreak++;
      if (runningStreak > bestStreak) {
        bestStreak = runningStreak;
      }
    } else {
      runningStreak = 1;
    }
  }

  // Se o streak atual for maior que qualquer histórico passado, atualiza o recorde
  if (currentStreak > bestStreak) {
    bestStreak = currentStreak;
  }

  return {
    currentStreak,
    bestStreak,
    totalDays: uniqueDateTimestamps.length,
  };
}
