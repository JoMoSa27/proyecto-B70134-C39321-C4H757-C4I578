import type { PlayerInput } from '../docs/src/core/types.ts';

function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAxis(value: unknown): value is -1 | 0 | 1 {
    return value === -1 || value === 0 || value === 1;
}

function isSlot(value: unknown): value is 0 | 1 | 2 | 3 | 'next' | null {
    return value === null
        || value === 'next'
        || value === 0
        || value === 1
        || value === 2
        || value === 3;
}

/**
 * Valida una entrada enviada por un jugador.
 * @param raw Datos recibidos por Socket.IO.
 * @returns Entrada válida o null.
 */
export function parseInput(raw: unknown): PlayerInput | null {
    if (!isObject(raw)) {
        return null;
    }

    if (!isAxis(raw.moveX) || !isAxis(raw.moveY)) {
        return null;
    }

    if (
        raw.aimAngle !== null
        && (typeof raw.aimAngle !== 'number' || !Number.isFinite(raw.aimAngle))
    ) {
        return null;
    }

    if (
        typeof raw.use !== 'boolean'
        || typeof raw.drop !== 'boolean'
        || typeof raw.reload !== 'boolean'
    ) {
        return null;
    }

    if (!isSlot(raw.selectSlot)) {
        return null;
    }

    return {
        moveX: raw.moveX,
        moveY: raw.moveY,
        aimAngle: raw.aimAngle,
        use: raw.use,
        selectSlot: raw.selectSlot,
        drop: raw.drop,
        reload: raw.reload
    };
}
