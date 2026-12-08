'use client';

import { CheckCircle2, MapPin, Search, X } from 'lucide-react';
import * as React from 'react';
import { Button } from '../ui';
import { searchNominatim, type NominatimPlace } from './nominatim';
import type { AnchorRecord } from './settings-contract';

export interface AnchorPickerProps {
  anchor: AnchorRecord;
  title: string;
  subtitle: string;
  consentGranted: boolean;
  onChange: (next: AnchorRecord) => void;
}

export function AnchorPicker({
  anchor,
  title,
  subtitle,
  consentGranted,
  onChange,
}: AnchorPickerProps) {
  const [query, setQuery] = React.useState(anchor.address);
  const [results, setResults] = React.useState<NominatimPlace[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [searchedOnce, setSearchedOnce] = React.useState(false);

  const labelId = React.useId();
  const addressId = React.useId();

  React.useEffect(() => {
    setQuery(anchor.address);
  }, [anchor.address]);

  const handleSearch = async () => {
    if (!consentGranted) return;
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setError('Nhập ít nhất 3 ký tự để tra địa chỉ.');
      return;
    }

    setSearching(true);
    setError(null);
    setSearchedOnce(true);
    try {
      const places = await searchNominatim(trimmed);
      setResults(places);
    } catch {
      setError(
        'Không kết nối được Nominatim lúc này. Bạn có thể lưu tên điểm neo trước và thử lại sau.',
      );
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleSelectPlace = (place: NominatimPlace) => {
    onChange({
      ...anchor,
      address: place.displayName,
      lat: place.lat,
      lng: place.lng,
    });
    setQuery(place.displayName);
    setResults([]);
    setError(null);
  };

  const handleClearCoords = () => {
    onChange({
      ...anchor,
      address: '',
      lat: null,
      lng: null,
    });
    setQuery('');
    setResults([]);
  };

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-surface-2/50 p-4">
      <div className="space-y-0.5">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-fg">
          <MapPin className="h-4 w-4 text-accent" aria-hidden="true" />
          <span>{title}</span>
        </div>
        <p className="text-xs text-muted">{subtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-3">
        <label htmlFor={labelId} className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">
            Tên hiển thị
          </span>
          <input
            id={labelId}
            type="text"
            value={anchor.label}
            onChange={(e) => onChange({ ...anchor, label: e.target.value })}
            placeholder={anchor.key === 'home' ? 'Nhà' : 'Công ty'}
            className="min-h-[44px] w-full rounded-[10px] border border-line bg-bg-2 px-3 py-2 text-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          />
        </label>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={addressId}
            className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase"
          >
            Địa chỉ (OpenStreetMap)
          </label>
          <div className="flex flex-col gap-2">
            <input
              id={addressId}
              type="text"
              value={query}
              disabled={!consentGranted}
              onChange={(e) => {
                setQuery(e.target.value);
                onChange({ ...anchor, address: e.target.value });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearch();
                }
              }}
              placeholder={
                consentGranted
                  ? 'Ví dụ: 123 Nguyễn Huệ, Quận 1, TP.HCM'
                  : 'Bật đồng ý vị trí phía trên để tra địa chỉ'
              }
              className="min-h-[44px] w-full rounded-[10px] border border-line bg-bg-2 px-3 py-2 text-sm text-fg disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!consentGranted || searching}
              onClick={() => void handleSearch()}
              aria-label={`Tìm địa chỉ cho ${title}`}
              className="w-full"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              {searching ? 'Đang tìm…' : 'Tìm địa chỉ'}
            </Button>
          </div>
        </div>
      </div>

      {anchor.lat !== null && anchor.lng !== null && consentGranted ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-good/30 bg-good/10 px-3 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 text-fg">
            <CheckCircle2 className="h-3.5 w-3.5 text-good" aria-hidden="true" />
            Tọa độ đã làm tròn 3 chữ số: {anchor.lat.toFixed(3)},{' '}
            {anchor.lng.toFixed(3)}
          </span>
          <button
            type="button"
            onClick={handleClearCoords}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2.5 py-2 font-medium text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Xóa tọa độ
          </button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : null}

      {results.length > 0 ? (
        <ul
          className="divide-y divide-line rounded-xl border border-line bg-surface"
          aria-label={`Kết quả địa chỉ cho ${title}`}
        >
          {results.map((place) => (
            <li key={place.placeId}>
              <button
                type="button"
                onClick={() => handleSelectPlace(place)}
                className="flex min-h-[44px] w-full flex-col items-start gap-1 px-3 py-2.5 text-left text-xs text-fg transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
              >
                <span className="w-full break-words leading-snug">
                  {place.displayName}
                </span>
                <span className="font-mono text-[11px] text-muted">
                  {place.lat.toFixed(3)}, {place.lng.toFixed(3)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : searchedOnce && !searching && !error ? (
        <p className="text-xs text-muted">
          Không tìm thấy địa chỉ phù hợp. Hãy thêm tên quận hoặc thành phố.
        </p>
      ) : null}
    </div>
  );
}
