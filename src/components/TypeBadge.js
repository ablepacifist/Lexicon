import React from 'react';

export const TYPE_COLORS = {
    Fire: '#f97316', Water: '#3b82f6', Grass: '#22c55e', Electric: '#eab308',
    Psychic: '#ec4899', Ice: '#06b6d4', Dragon: '#7c3aed', Dark: '#374151',
    Normal: '#9ca3af', Fighting: '#b45309', Poison: '#a855f7', Ground: '#d97706',
    Flying: '#60a5fa', Bug: '#65a30d', Rock: '#78716c', Ghost: '#6366f1',
    Steel: '#64748b', Fairy: '#f472b6',
};

export default function TypeBadge({ type }) {
    if (!type) return null;
    return (
        <span style={{
            background: TYPE_COLORS[type] || '#9ca3af',
            color: 'white', padding: '2px 6px', borderRadius: 10,
            fontSize: 10, fontWeight: 'bold', marginRight: 3,
        }}>{type}</span>
    );
}
