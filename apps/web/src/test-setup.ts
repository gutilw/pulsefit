import 'fake-indexeddb/auto'; // IndexedDB de mentira (o jsdom não tem)
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => cleanup());
