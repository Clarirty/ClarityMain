import { z } from 'zod';

// Los avisos de validación que llegan al frontend (`fieldErrors`) salían en inglés ("Too small: expected string...").
z.config(z.locales.es());
