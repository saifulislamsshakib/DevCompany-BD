import { LayoutGrid, List, MapPin, RotateCcw, Search, Star } from 'lucide-react';
import { DEFAULT_CATEGORIES } from '../utils/formatters.js';

export const CompanyFilters = ({
  filters,
  categories = DEFAULT_CATEGORIES,
  viewMode,
  onViewModeChange,
  onFilterChange,
  onResetFilters,
}) => {
  const hasActiveFilters = Boolean(
    filters.q ||
      filters.category ||
      filters.location ||
      filters.checkStatus ||
      filters.isFavorite
  );

  const sortValue = `${filters.sortBy}:${filters.sortOrder}`;

  const handleSortChange = (value) => {
    const [sortBy, sortOrder] = value.split(':');
    onFilterChange({ sortBy, sortOrder, page: 1 });
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        {/* Search by company name */}
        <div className="md:col-span-4 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filters.q}
            onChange={(e) => onFilterChange({ q: e.target.value, page: 1 })}
            placeholder="Search company name..."
            className="w-full pl-10 pr-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>

        {/* Category filter */}
        <div className="md:col-span-3">
          <select
            value={filters.category}
            onChange={(e) => onFilterChange({ category: e.target.value, page: 1 })}
            aria-label="Filter by category"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        {/* Location filter */}
        <div className="md:col-span-3 relative">
          <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filters.location}
            onChange={(e) => onFilterChange({ location: e.target.value, page: 1 })}
            placeholder="Location (e.g. Dhaka)"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>

        {/* Check status filter */}
        <div className="md:col-span-2">
          <select
            value={filters.checkStatus}
            onChange={(e) => onFilterChange({ checkStatus: e.target.value, page: 1 })}
            aria-label="Filter by check status"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          >
            <option value="">All Status</option>
            <option value="unchecked">Not Checked</option>
            <option value="checked">Checked</option>
            <option value="stale">Needs Recheck (14d+)</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onFilterChange({ isFavorite: !filters.isFavorite, page: 1 })
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              filters.isFavorite
                ? 'bg-amber-50 text-amber-700 border-amber-300'
                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Star
              className={`w-3.5 h-3.5 ${
                filters.isFavorite ? 'fill-amber-400 text-amber-500' : 'text-slate-400'
              }`}
            />
            <span>Favourites Only</span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear filters</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <label className="text-xs text-slate-500 font-medium hidden sm:inline">
            Sort:
          </label>
          <select
            value={sortValue}
            onChange={(e) => handleSortChange(e.target.value)}
            aria-label="Sort companies"
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="createdAt:desc">Newest Added</option>
            <option value="createdAt:asc">Oldest Added</option>
            <option value="companyName:asc">Name (A–Z)</option>
            <option value="companyName:desc">Name (Z–A)</option>
            <option value="lastCheckedAt:desc">Recently Checked</option>
            <option value="lastCheckedAt:asc">Least Recently Checked</option>
          </select>

          <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-slate-50">
            <button
              type="button"
              onClick={() => onViewModeChange('table')}
              aria-label="Table view"
              title="Table view"
              className={`p-1.5 rounded-md transition cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white text-indigo-600 shadow-xs'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('cards')}
              aria-label="Card view"
              title="Card view"
              className={`p-1.5 rounded-md transition cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-white text-indigo-600 shadow-xs'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
