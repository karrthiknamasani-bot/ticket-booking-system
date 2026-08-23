import React, { useState, useEffect } from 'react';

export interface LayoutSeat {
    row: string;
    col: string;
    categoryName: string;
}

export interface SeatLayoutBuilderProps {
    initialCategories?: { name: string }[];
    initialSeats?: LayoutSeat[];
    onChange: (categories: { name: string }[], seats: LayoutSeat[], capacity: number) => void;
    readOnly?: boolean;
}

const CATEGORY_COLORS: Record<string, { bg: string; border: string; text: string; dot: string }> = {
    STANDARD: { bg: 'bg-sky-500/20', border: 'border-sky-500/50', text: 'text-sky-300', dot: 'bg-sky-400' },
    PREMIUM: { bg: 'bg-purple-500/20', border: 'border-purple-500/50', text: 'text-purple-300', dot: 'bg-purple-400' },
    VIP: { bg: 'bg-amber-500/20', border: 'border-amber-500/50', text: 'text-amber-300', dot: 'bg-amber-400' },
    RECLINER: { bg: 'bg-emerald-500/20', border: 'border-emerald-500/50', text: 'text-emerald-300', dot: 'bg-emerald-400' },
    BALCONY: { bg: 'bg-rose-500/20', border: 'border-rose-500/50', text: 'text-rose-300', dot: 'bg-rose-400' }
};

const DEFAULT_COLOR = { bg: 'bg-indigo-500/20', border: 'border-indigo-500/50', text: 'text-indigo-300', dot: 'bg-indigo-400' };

export const getCategoryColor = (name: string) => {
    const key = name.toUpperCase();
    return CATEGORY_COLORS[key] || DEFAULT_COLOR;
};

const ROW_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export const SeatLayoutBuilder: React.FC<SeatLayoutBuilderProps> = ({
    initialCategories = [{ name: 'STANDARD' }, { name: 'PREMIUM' }, { name: 'VIP' }],
    initialSeats = [],
    onChange,
    readOnly = false
}) => {
    const [categories, setCategories] = useState<{ name: string }[]>(initialCategories);
    const [newCatName, setNewCatName] = useState('');
    const [activeCategory, setActiveCategory] = useState<string>(
        initialCategories.length > 0 ? initialCategories[0].name.toUpperCase() : 'STANDARD'
    );

    const maxRowIdx = initialSeats.reduce((max, s) => {
        const idx = ROW_LETTERS.indexOf(s.row.toUpperCase());
        return idx > max ? idx : max;
    }, 4);

    const maxColIdx = initialSeats.reduce((max, s) => {
        const c = parseInt(s.col, 10);
        return !isNaN(c) && c > max ? c : max;
    }, 8);

    const [rowCount, setRowCount] = useState<number>(Math.min(26, Math.max(5, maxRowIdx + 1)));
    const [colCount, setColCount] = useState<number>(Math.min(24, Math.max(8, maxColIdx)));

    const [seatMap, setSeatMap] = useState<Map<string, string>>(() => {
        const map = new Map<string, string>();
        for (const s of initialSeats) {
            map.set(`${s.row.toUpperCase()}-${s.col}`, s.categoryName.toUpperCase());
        }
        return map;
    });

    useEffect(() => {
        const seatsArray: LayoutSeat[] = [];
        seatMap.forEach((categoryName, key) => {
            const [row, col] = key.split('-');
            seatsArray.push({ row, col, categoryName });
        });
        onChange(categories, seatsArray, seatsArray.length);
    }, [categories, seatMap]);

    const handleCellClick = (row: string, col: string) => {
        if (readOnly) return;
        const key = `${row}-${col}`;
        const newMap = new Map(seatMap);

        if (newMap.has(key)) {
            const currentCat = newMap.get(key);
            if (currentCat === activeCategory) {
                newMap.delete(key);
            } else {
                newMap.set(key, activeCategory);
            }
        } else {
            newMap.set(key, activeCategory);
        }
        setSeatMap(newMap);
    };

    const handleAddCategory = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = newCatName.trim().toUpperCase();
        if (!trimmed) return;
        if (categories.some(c => c.name.toUpperCase() === trimmed)) {
            setActiveCategory(trimmed);
            setNewCatName('');
            return;
        }
        const updated = [...categories, { name: trimmed }];
        setCategories(updated);
        setActiveCategory(trimmed);
        setNewCatName('');
    };

    const handleFillRow = (row: string) => {
        if (readOnly) return;
        const newMap = new Map(seatMap);
        for (let c = 1; c <= colCount; c++) {
            newMap.set(`${row}-${c}`, activeCategory);
        }
        setSeatMap(newMap);
    };

    const handleClearRow = (row: string) => {
        if (readOnly) return;
        const newMap = new Map(seatMap);
        for (let c = 1; c <= colCount; c++) {
            newMap.delete(`${row}-${c}`);
        }
        setSeatMap(newMap);
    };

    const categoryCounts: Record<string, number> = {};
    categories.forEach(c => {
        categoryCounts[c.name.toUpperCase()] = 0;
    });
    seatMap.forEach((cat) => {
        categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    });

    const totalCapacity = seatMap.size;

    return (
        <div className="space-y-6">
            {/* Category Palette & Toolbar */}
            <div className="bg-[#111318] p-4 rounded-xl border border-[#272b35] flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-400 mr-2">
                        {readOnly ? 'Configured Tiers:' : 'Active Tier:'}
                    </span>
                    {categories.map(cat => {
                        const style = getCategoryColor(cat.name);
                        const isSelected = activeCategory === cat.name.toUpperCase();
                        if (readOnly) {
                            return (
                                <div
                                    key={cat.name}
                                    className={`inline-flex items-center space-x-2 px-3 py-1.5 rounded-lg text-xs font-semibold border ${style.bg} ${style.border} ${style.text} cursor-default`}
                                >
                                    <span className={`w-2.5 h-2.5 rounded-full ${style.dot}`} />
                                    <span>{cat.name}</span>
                                    <span className="text-[10px] opacity-75 font-mono">({categoryCounts[cat.name.toUpperCase()] || 0})</span>
                                </div>
                            );
                        }
                        return (
                            <button
                                key={cat.name}
                                type="button"
                                onClick={() => setActiveCategory(cat.name.toUpperCase())}
                                className={`inline-flex items-center space-x-2 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                                    isSelected
                                        ? `${style.bg} ${style.border} ${style.text} ring-2 ring-purple-500/40 shadow-lg`
                                        : 'bg-[#1f232d] border-[#272b35] text-gray-400 hover:text-gray-200'
                                }`}
                            >
                                <span className={`w-2.5 h-2.5 rounded-full ${style.dot}`} />
                                <span>{cat.name}</span>
                                <span className="text-[10px] opacity-75 font-mono">({categoryCounts[cat.name.toUpperCase()] || 0})</span>
                            </button>
                        );
                    })}

                    {!readOnly && (
                        <form onSubmit={handleAddCategory} className="flex items-center space-x-1.5 ml-2">
                            <input
                                type="text"
                                value={newCatName}
                                onChange={e => setNewCatName(e.target.value)}
                                placeholder="+ New Tier"
                                className="w-24 px-2.5 py-1 text-xs bg-[#111318] border border-[#272b35] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-purple-500"
                            />
                            <button
                                type="submit"
                                className="px-2.5 py-1 text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white rounded-lg transition-colors"
                            >
                                Add
                            </button>
                        </form>
                    )}
                </div>

                {!readOnly && (
                    <div className="flex items-center space-x-4 text-xs text-gray-300">
                        <div className="flex items-center space-x-2 bg-[#111318] px-3 py-1.5 rounded-lg border border-[#272b35]">
                            <span className="font-semibold text-gray-400">Rows:</span>
                            <button
                                type="button"
                                onClick={() => setRowCount(Math.max(1, rowCount - 1))}
                                className="w-5 h-5 flex items-center justify-center bg-[#1f232d] hover:bg-[#282d3a] rounded text-white"
                            >
                                -
                            </button>
                            <span className="font-mono font-bold text-white w-4 text-center">{rowCount}</span>
                            <button
                                type="button"
                                onClick={() => setRowCount(Math.min(26, rowCount + 1))}
                                className="w-5 h-5 flex items-center justify-center bg-[#1f232d] hover:bg-[#282d3a] rounded text-white"
                            >
                                +
                            </button>
                        </div>

                        <div className="flex items-center space-x-2 bg-[#111318] px-3 py-1.5 rounded-lg border border-[#272b35]">
                            <span className="font-semibold text-gray-400">Columns:</span>
                            <button
                                type="button"
                                onClick={() => setColCount(Math.max(1, colCount - 1))}
                                className="w-5 h-5 flex items-center justify-center bg-[#1f232d] hover:bg-[#282d3a] rounded text-white"
                            >
                                -
                            </button>
                            <span className="font-mono font-bold text-white w-4 text-center">{colCount}</span>
                            <button
                                type="button"
                                onClick={() => setColCount(Math.min(24, colCount + 1))}
                                className="w-5 h-5 flex items-center justify-center bg-[#1f232d] hover:bg-[#282d3a] rounded text-white"
                            >
                                +
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Visual Cinema Screen & Grid */}
            <div className="bg-[#111318] p-6 rounded-2xl border border-[#272b35] overflow-x-auto shadow-2xl">
                <div className="max-w-2xl mx-auto mb-10 text-center">
                    <div className="h-2.5 bg-gradient-to-r from-purple-500/10 via-purple-500/60 to-purple-500/10 rounded-full shadow-[0_0_20px_rgba(124,92,255,0.4)] mb-3" />
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.3em] text-gray-400">
                        Cinema Screen / Stage
                    </span>
                </div>

                <div className="flex flex-col items-center space-y-2.5 min-w-max">
                    {Array.from({ length: rowCount }, (_, rIdx) => {
                        const rowLetter = ROW_LETTERS[rIdx];
                        return (
                            <div key={rowLetter} className="flex items-center space-x-2">
                                <div className="w-8 text-center font-mono font-bold text-xs text-gray-400 flex items-center justify-center">
                                    {rowLetter}
                                </div>

                                {!readOnly && (
                                    <div className="flex items-center space-x-1 opacity-0 hover:opacity-100 transition-opacity">
                                        <button
                                            type="button"
                                            onClick={() => handleFillRow(rowLetter)}
                                            title="Fill Row"
                                            className="text-[9px] px-1 py-0.5 bg-purple-600/30 text-purple-300 rounded hover:bg-purple-600/60"
                                        >
                                            Fill
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleClearRow(rowLetter)}
                                            title="Clear Row"
                                            className="text-[9px] px-1 py-0.5 bg-red-600/30 text-red-300 rounded hover:bg-red-600/60"
                                        >
                                            Clr
                                        </button>
                                    </div>
                                )}

                                <div className="flex items-center space-x-2">
                                    {Array.from({ length: colCount }, (_, cIdx) => {
                                        const colNum = (cIdx + 1).toString();
                                        const key = `${rowLetter}-${colNum}`;
                                        const category = seatMap.get(key);
                                        const isSeat = Boolean(category);
                                        const style = category ? getCategoryColor(category) : null;

                                        return (
                                            <button
                                                key={colNum}
                                                type="button"
                                                onClick={() => handleCellClick(rowLetter, colNum)}
                                                disabled={readOnly}
                                                title={isSeat ? `Seat ${rowLetter}${colNum} (${category})` : `Aisle ${rowLetter}${colNum}`}
                                                className={`w-9 h-9 rounded-lg flex flex-col items-center justify-center text-[10px] font-bold font-mono transition-all transform ${
                                                    readOnly
                                                        ? isSeat
                                                            ? `${style?.bg} ${style?.border} ${style?.text} border shadow-md cursor-default pointer-events-none`
                                                            : 'opacity-0 pointer-events-none'
                                                        : isSeat
                                                        ? `${style?.bg} ${style?.border} ${style?.text} border shadow-md hover:scale-105 cursor-pointer`
                                                        : 'bg-[#171a21]/50 border border-dashed border-gray-700/60 text-gray-600 hover:border-gray-500 hover:text-gray-400 cursor-pointer'
                                                }`}
                                            >
                                                {isSeat ? (
                                                    <span>{colNum}</span>
                                                ) : (
                                                    <span className="text-[9px] opacity-40">·</span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>

                                <div className="w-8 text-center font-mono font-bold text-xs text-gray-400 flex items-center justify-center">
                                    {rowLetter}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Live Metrics & Validation Checklist */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#171a21] p-4 rounded-xl border border-[#272b35]">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">
                        Capacity Breakdown
                    </h4>
                    <div className="flex items-baseline space-x-3 mb-3">
                        <span className="text-3xl font-black text-white font-mono">{totalCapacity}</span>
                        <span className="text-xs text-gray-400 font-medium">Total Configured Seats</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {categories.map(cat => {
                            const count = categoryCounts[cat.name.toUpperCase()] || 0;
                            const style = getCategoryColor(cat.name);
                            return (
                                <div
                                    key={cat.name}
                                    className={`px-3 py-1 rounded-lg border text-xs font-semibold ${style.bg} ${style.border} ${style.text} flex items-center space-x-1.5`}
                                >
                                    <span>{cat.name}:</span>
                                    <span className="font-mono font-bold">{count}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>

                <div className="bg-[#171a21] p-4 rounded-xl border border-[#272b35] flex flex-col justify-center">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2.5">
                        Layout Validation Status
                    </h4>
                    <div className="space-y-1.5 text-xs">
                        <div className="flex items-center space-x-2">
                            <span className={totalCapacity > 0 ? 'text-emerald-400' : 'text-amber-400'}>
                                {totalCapacity > 0 ? '✓' : '✗'}
                            </span>
                            <span className={totalCapacity > 0 ? 'text-gray-300' : 'text-amber-300'}>
                                {totalCapacity > 0 ? `${totalCapacity} seats placed in topology` : 'No seats configured yet (click cells above to add seats)'}
                            </span>
                        </div>
                        <div className="flex items-center space-x-2">
                            <span className="text-emerald-400">✓</span>
                            <span className="text-gray-300">
                                {categories.length} seat tiers defined
                            </span>
                        </div>
                        <div className="flex items-center space-x-2">
                            <span className="text-emerald-400">✓</span>
                            <span className="text-gray-300">
                                Coordinates unique and valid
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
