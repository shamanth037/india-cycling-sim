'use client';

import React, { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { SmartTrainerController, calculateVirtualSpeed } from '../lib/bluetooth';
import { INDIAN_PRESET_ROUTES, parseGpxFile, RoutePoint } from '../lib/routes';

mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '';

export default function IndiaCyclingGame() {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const trainerRef = useRef<SmartTrainerController>(new SmartTrainerController());

  const [selectedRouteKey, setSelectedRouteKey] = useState<string>('nandiHills');
  const [routePoints, setRoutePoints] = useState<RoutePoint[]>(INDIAN_PRESET_ROUTES.nandiHills.points);
  const [isBleConnected, setIsBleConnected] = useState(false);
  const [watts, setWatts] = useState(150);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [distanceCovered, setDistanceCovered] = useState(0);
  const [ghostDistance, setGhostDistance] = useState(0);
  const [currentGrade, setCurrentGrade] = useState(5.2);
  const [weather, setWeather] = useState<'clear' | 'monsoon' | 'fog'>('clear');

  useEffect(() => {
    if (!mapContainer.current) return;

    const map = new mapboxgl.Map({
      container: mapContainer.current,
      style: 'mapbox://styles/mapbox/satellite-streets-v12',
      center: INDIAN_PRESET_ROUTES.nandiHills.center,
      zoom: 15.5,
      pitch: 72,
      bearing: 45,
      antialias: true,
    });

    map.on('style.load', () => {
      map.addSource('mapbox-dem', {
        type: 'raster-dem',
        url: 'mapbox://mapbox.mapbox-terrain-dem-v1',
        tileSize: 512,
        maxzoom: 14,
      });
      map.setTerrain({ source: 'mapbox-dem', exaggeration: 1.3 });
    });

    mapRef.current = map;
    return () => map.remove();
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    if (weather === 'monsoon') {
      map.setFog({ range: [0.5, 4], color: '#2b3a4a', 'horizon-blend': 0.3 });
    } else if (weather === 'fog') {
      map.setFog({ range: [0.2, 2.5], color: '#d8dee9', 'horizon-blend': 0.5 });
    } else {
      map.setFog({ range: new Array(2, 12) as [number, number], color: '#ffffff', 'horizon-blend': 0.1 });
    }
  }, [weather]);

  useEffect(() => {
    const interval = setInterval(() => {
      const activePt =
        routePoints.find((p) => p.distanceFromStart >= distanceCovered) || routePoints[routePoints.length - 1];
      const grade = activePt?.grade || 0;
      setCurrentGrade(grade);

      const vKmh = calculateVirtualSpeed(watts, grade);
      setSpeedKmh(vKmh);

      const metersPerTick = (vKmh / 3.6) * 0.1;
      setDistanceCovered((prev) => prev + metersPerTick);
      setGhostDistance((prev) => prev + (22 / 3.6) * 0.1);

      if (isBleConnected) {
        trainerRef.current.setGradeResistance(grade);
      }

      if (mapRef.current && activePt) {
        mapRef.current.easeTo({
          center: [activePt.lng, activePt.lat],
          duration: 100,
          easing: (t) => t,
        });
      }
    }, 100);

    return () => clearInterval(interval);
  }, [watts, distanceCovered, routePoints, isBleConnected]);

  const handleConnectTrainer = async () => {
    const ok = await trainerRef.current.connect((data) => {
      setWatts(data.watts);
    });
    setIsBleConnected(ok);
  };

  const handleRouteChange = (key: string) => {
    setSelectedRouteKey(key);
    const route = INDIAN_PRESET_ROUTES[key];
    setRoutePoints(route.points);
    setDistanceCovered(0);
    setGhostDistance(0);
    mapRef.current?.flyTo({ center: route.center, zoom: 15.5, pitch: 72 });
  };

  const handleGpxUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const customPoints = await parseGpxFile(file);
    if (customPoints.length > 0) {
      setRoutePoints(customPoints);
      setDistanceCovered(0);
      setGhostDistance(0);
      mapRef.current?.flyTo({ center: [customPoints[0].lng, customPoints[0].lat], zoom: 15 });
    }
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950 text-white font-sans">
      <div ref={mapContainer} className="absolute inset-0 w-full h-full" />

      {weather === 'monsoon' && (
        <div className="pointer-events-none absolute inset-0 bg-blue-950/25 backdrop-blur-[1px]" />
      )}

      <div className="absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-3 bg-slate-900/85 backdrop-blur-md p-4 rounded-xl border border-slate-700">
        <div className="flex items-center gap-3">
          <select
            value={selectedRouteKey}
            onChange={(e) => handleRouteChange(e.target.value)}
            className="bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm"
          >
            {Object.entries(INDIAN_PRESET_ROUTES).map(([key, r]) => (
              <option key={key} value={key}>
                {r.name}
              </option>
            ))}
          </select>

          <label className="cursor-pointer bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm">
            Upload Strava .GPX
            <input type="file" accept=".gpx" onChange={handleGpxUpload} className="hidden" />
          </label>

          <select
            value={weather}
            onChange={(e) => setWeather(e.target.value as 'clear' | 'monsoon' | 'fog')}
            className="bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm"
          >
            <option value="clear">Clear Indian Morning</option>
            <option value="monsoon">Monsoon Rain</option>
            <option value="fog">Himalayan Fog</option>
          </select>
        </div>

        <button
          onClick={handleConnectTrainer}
          className={`px-4 py-2 rounded-lg font-semibold text-sm transition ${
            isBleConnected ? 'bg-emerald-600' : 'bg-orange-600 hover:bg-orange-500'
          }`}
        >
          {isBleConnected ? 'Smart Trainer Connected (FTMS)' : 'Pair Smart Trainer (Bluetooth)'}
        </button>
      </div>

      <div className="absolute bottom-6 left-6 right-6 grid grid-cols-2 md:grid-cols-5 gap-4 bg-slate-900/90 backdrop-blur-md p-5 rounded-2xl border border-slate-700">
        <div>
          <p className="text-xs text-slate-400 uppercase">Speed</p>
          <p className="text-3xl font-bold text-orange-400">
            {speedKmh.toFixed(1)} <span className="text-sm">km/h</span>
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-400 uppercase">Power</p>
          <p className="text-3xl font-bold">
            {watts} <span className="text-sm">W</span>
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-400 uppercase">Road Grade</p>
          <p className="text-3xl font-bold text-rose-400">{currentGrade.toFixed(1)}%</p>
        </div>
        <div>
          <p className="text-xs text-slate-400 uppercase">Distance vs Ghost</p>
          <p className="text-lg font-semibold">
            {(distanceCovered / 1000).toFixed(2)} km{' '}
            <span className={distanceCovered >= ghostDistance ? 'text-emerald-400' : 'text-rose-400'}>
              ({distanceCovered >= ghostDistance ? '+' : ''}
              {Math.round(distanceCovered - ghostDistance)}m)
            </span>
          </p>
        </div>

        <div className="col-span-2 md:col-span-1 flex flex-col justify-center">
          <label className="text-xs text-slate-400 mb-1">Test Watts (No Trainer): {watts}W</label>
          <input
            type="range"
            min={0}
            max={600}
            value={watts}
            disabled={isBleConnected}
            onChange={(e) => setWatts(Number(e.target.value))}
            className="accent-orange-500"
          />
        </div>
      </div>
    </main>
  );
}
