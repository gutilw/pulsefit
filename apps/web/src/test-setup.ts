import 'fake-indexeddb/auto'; // IndexedDB de mentira (o jsdom não tem)
import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// Quanto o findBy/waitFor espera antes de desistir. O padrão (1 s) é curto quando a máquina
// está carregada (ex.: com a medição de cobertura ligada): as telas carregam em partes (lazy) e
// a primeira pode demorar mais que isso. Teste que passa continua terminando na hora.
configure({ asyncUtilTimeout: 3000 });

afterEach(() => cleanup());
