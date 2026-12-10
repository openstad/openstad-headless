import DataStore from '@openstad-headless/data-store/src';
import '@openstad-headless/document-map/src/gesture';
import { ClickableImage } from '@openstad-headless/ui/src/clickable-image';
import type { LeafletMouseEvent } from 'leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import React from 'react';
import type { PropsWithChildren } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  Circle,
  Marker as LeafletMarkerComponent,
  Polyline,
  Popup,
} from 'react-leaflet';
// @ts-ignore
import { MapContainer } from 'react-leaflet/MapContainer';
// @ts-ignore
import { useMap, useMapEvents } from 'react-leaflet/hooks';

import { toCssLength } from '../../lib/css-length';
import { loadWidget } from '../../lib/load-widget';
import { Area, isPointInArea } from './area';
import { AutoZoom } from './auto-zoom';
import './css/base-map.css';
import { InvalidateSizeOnResize } from './invalidate-size-on-resize';
import { focusFirstTabbableAfter } from './lib/focus-after';
import parseLocation from './lib/parse-location';
import { isSafeUrl, sanitizeColor } from './lib/sanitize';
import { MapAccessibleName } from './map-accessible-name';
import { MapConsumer } from './map-consumer';
import Marker from './marker';
import MarkerClusterGroup from './marker-cluster-group';
import MarkerIcon from './marker-icon';
import { PanToLocation } from './pan-to-location';
import TileLayer from './tile-layer';
import type { BaseMapWidgetProps } from './types/basemap-widget-props';
import type { LocationType } from './types/location';
import type { MarkerProps } from './types/marker-props';
import type { DataLayer } from './types/resource-overview-map-widget-props';

declare module 'leaflet' {
  function mapInteraction(map: L.Map, options?: any): any;
}

// ToDo: import { searchAddressByLatLng, suggestAddresses, LookupLatLngByAddressId } from './lib/search.js';

function isRdCoordinates(x: number, y: number) {
  return x > 0 && x < 300000 && y > 300000 && y < 620000; // Typische ranges voor RD-coördinaten
}

function generateColorSwatchSVG(color: string): string {
  const safe = sanitizeColor(color);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 13 13"><rect width="13" height="13" rx="2" fill="${safe}" /></svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

function generateLineStyleSVG(features: any[]): string {
  const DEFAULT_STYLE = {
    stroke: 'rgb(85, 85, 85)',
    'stroke-width': 2,
    'stroke-opacity': 1,
  };

  const styleMap: Record<
    string,
    { count: number; width: number; color: string; opacity: number }
  > = {};

  features.forEach((feature) => {
    if (feature.geometry?.type !== 'LineString') return;

    const props = feature.properties || {};
    const stroke = props.stroke || DEFAULT_STYLE.stroke;
    const width = props['stroke-width'] || DEFAULT_STYLE['stroke-width'];
    const opacity = props['stroke-opacity'] ?? DEFAULT_STYLE['stroke-opacity'];

    const key = `${stroke}-${width}-${opacity}`;
    if (!styleMap[key]) {
      styleMap[key] = { count: 0, width, color: stroke, opacity };
    }
    styleMap[key].count++;
  });

  const totalWeight = Object.values(styleMap).reduce(
    (sum, style) => sum + style.width * style.count,
    0
  );

  let currentX = 0;
  const height = 13;
  const width = 13;
  const svgParts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
  ];

  Object.values(styleMap).forEach((style) => {
    const relativeWidth = ((style.width * style.count) / totalWeight) * width;
    svgParts.push(`
      <rect 
        x="${currentX}" 
        y="0" 
        width="${relativeWidth}" 
        height="${height}" 
        fill="${style.color}" 
        opacity="${style.opacity}" 
      />
    `);
    currentX += relativeWidth;
  });

  svgParts.push('</svg>');
  return `data:image/svg+xml;base64,${btoa(svgParts.join(''))}`;
}

// RD to WGS84 (lat, lon) conversion
const rdToWgs84 = (x: number, y: number) => {
  if (x < 1000) x *= 1000;
  if (y < 1000) y *= 1000;

  const x0 = 155000.0;
  const y0 = 463000.0;

  const f0 = 52.156160556;
  const l0 = 5.387638889;

  const a01 = 3236.0331637;
  const b10 = 5261.3028966;
  const a20 = -32.5915821;
  const b11 = 105.9780241;
  const a02 = -0.2472814;
  const b12 = 2.4576469;
  const a21 = -0.8501341;
  const b30 = -0.8192156;
  const a03 = -0.0655238;
  const b31 = -0.0560092;
  const a22 = -0.0171137;
  const b13 = 0.0560089;
  const a40 = 0.0052771;
  const b32 = -0.0025614;
  const a23 = -0.0003859;
  const b14 = 0.001277;
  const a41 = 0.0003314;
  const b50 = 0.0002574;
  const a04 = 0.0000371;
  const b33 = -0.0000973;
  const a42 = 0.0000143;
  const b51 = 0.0000293;
  const a24 = -0.000009;
  const b15 = 0.0000291;

  const dx = (x - x0) * Math.pow(10, -5);
  const dy = (y - y0) * Math.pow(10, -5);

  let df =
    a01 * dy +
    a20 * Math.pow(dx, 2) +
    a02 * Math.pow(dy, 2) +
    a21 * Math.pow(dx, 2) * dy +
    a03 * Math.pow(dy, 3);
  df +=
    a40 * Math.pow(dx, 4) +
    a22 * Math.pow(dx, 2) * Math.pow(dy, 2) +
    a04 * Math.pow(dy, 4) +
    a41 * Math.pow(dx, 4) * dy;
  df +=
    a23 * Math.pow(dx, 2) * Math.pow(dy, 3) +
    a42 * Math.pow(dx, 4) * Math.pow(dy, 2) +
    a24 * Math.pow(dx, 2) * Math.pow(dy, 4);

  const f = f0 + df / 3600;

  let dl =
    b10 * dx +
    b11 * dx * dy +
    b30 * Math.pow(dx, 3) +
    b12 * dx * Math.pow(dy, 2) +
    b31 * Math.pow(dx, 3) * dy;
  dl +=
    b13 * dx * Math.pow(dy, 3) +
    b50 * Math.pow(dx, 5) +
    b32 * Math.pow(dx, 3) * Math.pow(dy, 2) +
    b14 * dx * Math.pow(dy, 4);
  dl +=
    b51 * Math.pow(dx, 5) * dy +
    b33 * Math.pow(dx, 3) * Math.pow(dy, 3) +
    b15 * dx * Math.pow(dy, 5);

  const l = l0 + dl / 3600;

  const fWgs = f + (-96.862 - 11.714 * (f - 52) - 0.125 * (l - 5)) / 100000;
  const lWgs = l + (-37.902 + 0.329 * (f - 52) - 14.667 * (l - 5)) / 100000;

  return {
    lat: fWgs,
    lon: lWgs,
  };
};

const isLatLngLike = (value: any): value is { lat?: number; lng?: number } =>
  !!value && typeof value === 'object' && ('lat' in value || 'lng' in value);

const normalizeAreaLocations = (input: any): any => {
  if (!Array.isArray(input) || input.length === 0) return [];
  if (isLatLngLike(input[0])) return input.map(parseLocation);
  return input.map((entry) => normalizeAreaLocations(entry));
};

function MapInteraction({ isTouch }: { isTouch: boolean }) {
  const map = useMap();

  useEffect(() => {
    if (!L.mapInteraction) return;
    const instance = L.mapInteraction(map, { isTouch });
    return () => {
      if (instance?.destroy) instance.destroy();
    };
  }, [map, isTouch]);

  return null;
}

const BaseMap = ({
  iconCreateFunction = undefined,
  defaultIcon = undefined,

  area = undefined,
  areaId = undefined,
  renderArea = undefined,
  areaPolygonStyle = undefined,

  markers = [],

  autoZoomAndCenter = undefined,

  zoom = 7,
  scrollWheelZoom = true,
  center = {
    lat: 52.37104644463586,
    lng: 4.900402911007405,
  },

  tilesVariant = 'nlmaps',
  tiles = undefined,
  minZoom = 7,
  maxZoom = 20,

  categorize = undefined,

  // ToDo: search = false,

  clustering = {
    isActive: true,
  },

  onClick = undefined,
  onMarkerClick = undefined,

  width = '100%',
  height = undefined,
  adminOnlyPolygons = undefined,
  customPolygon = undefined,
  locationProx = undefined,
  dataLayerSettings = {
    datalayer: [],
    enableOnOffSwitching: false,
  },
  markerSets: markerSetsConfig = [],
  markerInteractionType = 'default',
  customLegend = [],
  zoomAfterInit = true,
  panToLocation = undefined,
  ...props
}: PropsWithChildren<
  BaseMapWidgetProps & {
    onClick?: (
      e: LeafletMouseEvent & { isInArea: boolean },
      map: object
    ) => void;
    panToLocation?: { lat: number; lng: number };
  }
>) => {
  const datastore = new DataStore({
    projectId: props.projectId,
    api: props.api,
    config: { api: props.api },
  });

  const { data: datalayers } = datastore.useDatalayer({
    projectId: props.projectId,
  });

  const hasMarkerSets =
    Array.isArray(markerSetsConfig) && markerSetsConfig.length > 0;
  const { data: allMarkerSets } = datastore.useMarkers({
    projectId: hasMarkerSets ? props.projectId : undefined,
  });

  let mapDataLayers: {
    layer: any;
    icon?: any;
    name: string;
    id: string;
    activeOnInit: boolean;
  }[] = [];
  const { datalayer, enableOnOffSwitching } = dataLayerSettings;
  const selectedDataLayers = datalayer || [];
  const showOnOffButtons = enableOnOffSwitching || false;

  if (
    selectedDataLayers &&
    Array.isArray(selectedDataLayers) &&
    Array.isArray(datalayers) &&
    datalayers.length > 0
  ) {
    selectedDataLayers.forEach(
      (selectedDataLayer: DataLayer, index: number) => {
        const foundDatalayer = datalayers.find((datalayer: DataLayer) => {
          const isMatch = datalayer.id === selectedDataLayer.id;
          return isMatch;
        });

        if (foundDatalayer) {
          const stableId = `layer-${index}`;

          mapDataLayers.push({
            layer: foundDatalayer.layer,
            icon: foundDatalayer.icon,
            name: selectedDataLayer.name,
            activeOnInit:
              typeof selectedDataLayer?.activeOnInit === 'boolean'
                ? selectedDataLayer.activeOnInit
                : true,
            id: stableId,
          });
        }
      }
    );
  }
  const [activeLayers, setActiveLayers] = useState<{ [key: string]: boolean }>(
    {}
  );

  useEffect(() => {
    if (mapDataLayers.length > 0 && Object.keys(activeLayers).length === 0) {
      const initialLayers = mapDataLayers.reduce(
        (acc, layer) => {
          acc[layer.id] = layer.activeOnInit;
          return acc;
        },
        {} as { [key: string]: boolean }
      );

      setActiveLayers(initialLayers);
    }
  }, [mapDataLayers]);

  const toggleLayer = (id: string) => {
    setActiveLayers((prevState) => ({
      ...prevState,
      [id]: !prevState[id],
    }));
  };

  const visibleMapDataLayers = mapDataLayers.filter(
    (layer) => activeLayers[layer.id]
  );

  const definedCenterPoint =
    center.lat && center.lng
      ? { lat: center.lat, lng: center.lng }
      : { lat: 52.37104644463586, lng: 4.900402911007405 };

  tilesVariant = props?.map?.tilesVariant || tilesVariant || 'nlmaps';
  const customUrlSetting =
    tilesVariant === 'custom' ? props?.map?.customUrl : undefined;

  // clustering throws errors; unclear why: it only happens in the built widgets, not in the dev components
  // it looks like a timing issue where not everything loads in the right order
  // so it is disabled for now
  clustering = {
    isActive: false,
  };

  let [currentMarkers, setCurrentMarkers] = useState(markers);
  let [currentPolyLines, setPolyLines] = useState<
    Array<{
      positions: [number, number][];
      style: {
        color: string;
        weight: number;
        opacity: number;
      };
    }>
  >([]);
  let [mapId] = useState(`${parseInt((Math.random() * 1e8) as any as string)}`);

  // map is ready
  useEffect(() => {
    const event = new CustomEvent('osc-map-is-ready', {
      detail: { id: mapId },
    });
    window.dispatchEvent(event);
  }, [mapId]);

  // markers
  useEffect(() => {
    if (visibleMapDataLayers.length === 0) {
      if (currentPolyLines.length > 0) {
        setPolyLines([]);
      }
      if (markers.length === 0 && currentMarkers.length === 0) {
        return;
      }
    }

    const processMarkers = () => {
      const result = [...markers];
      const polyLines: {
        positions: [number, number][];
        style: {
          color: string;
          weight: number;
          opacity: number;
        };
      }[] = [];

      // Process map data layers
      if (visibleMapDataLayers.length > 0) {
        visibleMapDataLayers.forEach((dataLayer: any) => {
          const records = dataLayer?.layer?.result?.records;
          const geoJsonFeatures = dataLayer?.layer?.features;

          // Process records
          if (records?.length) {
            records.forEach((record: any) => {
              const { lat, lon, titel, inhoud } = record;
              const long = lon || record.long;

              if (lat && long) {
                const icon = dataLayer?.icon?.[0]?.url;
                if (icon) {
                  result.push({
                    lat,
                    lng: long,
                    title: titel,
                    description: inhoud,
                    markerId: `record-${lat}-${long}-${titel || 'marker'}`,
                    isVisible: true,
                    isClustered: false,
                    icon: L.icon({
                      iconUrl: icon,
                      iconSize: [30, 40],
                      iconAnchor: [15, 40],
                      className: 'custom-image-icon',
                    }),
                  });
                }
              }
            });
          }

          // Process GeoJSON features
          if (geoJsonFeatures?.length) {
            geoJsonFeatures.forEach((feature: any) => {
              if (!feature.geometry) return;
              const geometryType = feature.geometry?.type;

              if (geometryType === 'LineString') {
                const coordinates = feature.geometry?.coordinates || [];
                const latlngs = coordinates.map(
                  ([lng, lat]: [number, number]) => {
                    if (isRdCoordinates(lng, lat)) {
                      const converted = rdToWgs84(lng, lat);
                      return [converted.lat, converted.lon];
                    }
                    return [lat, lng];
                  }
                );

                polyLines.push({
                  positions: latlngs,
                  style: {
                    color: feature?.properties?.stroke || 'rgb(85, 85, 85)',
                    weight: feature?.properties?.['stroke-width'] || 2,
                    opacity: feature?.properties?.['stroke-opacity'] ?? 1,
                  },
                });
              } else if (geometryType === 'Point') {
                const coordinates = feature.geometry?.coordinates;
                let lat = coordinates?.[1];
                let long = coordinates?.[0];
                const { Objectnaam, Locatieaanduiding } = feature.properties;

                if (isRdCoordinates(long, lat)) {
                  const converted = rdToWgs84(long, lat);
                  lat = converted.lat;
                  long = converted.lon;
                }

                if (lat && long) {
                  const icon = dataLayer?.icon?.[0]?.url;
                  if (icon) {
                    result.push({
                      lat,
                      lng: long,
                      title: Objectnaam,
                      description: Locatieaanduiding,
                      markerId: `feature-${lat}-${long}-${
                        Objectnaam || 'marker'
                      }`,
                      isVisible: true,
                      isClustered: false,
                      icon: L.icon({
                        iconUrl: icon,
                        iconSize: [30, 40],
                        iconAnchor: [15, 40],
                        className: 'custom-image-icon',
                      }),
                    });
                  }
                }
              }
            });
          }
        });
      }

      // Process markers
      const processedMarkers = result.map((marker) => {
        parseLocation(marker);

        const mergedOnClick = [
          ...(marker.onClick ?? []),
          ...(onMarkerClick ? [onMarkerClick] : []),
        ];

        const markerData: MarkerProps = {
          ...marker,
          markerId: marker.markerId || `marker-${marker.lat}-${marker.lng}`,
          iconCreateFunction: marker.iconCreateFunction || iconCreateFunction,
          onClick: mergedOnClick,
          isVisible: true,
          isClustered:
            clustering?.isActive && !marker.doNotCluster ? false : undefined,
        };

        // Handle categorization
        if (
          categorize?.categorizeByField &&
          markerData.data?.[categorize.categorizeByField]
        ) {
          const type = markerData.data[categorize.categorizeByField];
          const category = categorize.categories?.[type];
          if (category && !markerData.icon) {
            const icon =
              category.icon ||
              (category.color
                ? { ...defaultIcon, color: category.color }
                : undefined);
            if (icon) markerData.icon = icon;
          }
        }

        // Handle default icon
        if (!markerData.icon && defaultIcon) {
          markerData.icon = markerData.color
            ? { ...defaultIcon, color: markerData.color }
            : defaultIcon;
        }

        return markerData;
      });

      return { markers: processedMarkers, polyLines };
    };

    const { markers: newMarkers, polyLines: newPolyLines } = processMarkers();

    // Only update state if there are actual changes
    const markersChanged =
      newMarkers.length !== currentMarkers.length ||
      newMarkers.some(
        (marker, index) =>
          marker.markerId !== currentMarkers[index]?.markerId ||
          marker.lat !== currentMarkers[index]?.lat ||
          marker.lng !== currentMarkers[index]?.lng ||
          marker.isSelected !== currentMarkers[index]?.isSelected
      );

    if (markersChanged) {
      setCurrentMarkers(newMarkers);
    }

    // Only update polyLines if there are actual changes
    const polyLinesChanged =
      newPolyLines.length !== currentPolyLines.length ||
      newPolyLines.some(
        (polyLine, index) =>
          polyLine.positions.length !==
            currentPolyLines[index]?.positions.length ||
          polyLine.style.color !== currentPolyLines[index]?.style.color ||
          polyLine.style.weight !== currentPolyLines[index]?.style.weight ||
          polyLine.style.opacity !== currentPolyLines[index]?.style.opacity
      );

    if (polyLinesChanged) {
      setPolyLines(newPolyLines);
    }
  }, [
    markers,
    visibleMapDataLayers,
    iconCreateFunction,
    defaultIcon,
    categorize,
    clustering,
    onMarkerClick,
  ]);

  let clusterMarkers: MarkerProps[] = [];

  // ToDo: why can't these just be passed as props
  const tileLayerProps = {
    ...props,
    tilesVariant,
    customUrl: customUrlSetting,
    tiles,
    minZoom,
    maxZoom,
  };

  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [containerReady, setContainerReady] = useState(false);
  const containerWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if ('ontouchstart' in window) {
      setIsTouchDevice(true);
    }
  }, []);

  // Every map gets a skip link: all markers are tabbable, so without it you tab
  // through hundreds of pins before you can move on (2.4.1)
  const skipTargetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerWrapperRef.current;
    if (!el) return;

    const widthValue = toCssLength(width);
    const heightValue = toCssLength(height);

    if (widthValue) {
      el.style.setProperty('--basemap-map-width', widthValue);
    } else {
      el.style.removeProperty('--basemap-map-width');
    }

    if (heightValue) {
      el.style.setProperty('--basemap-map-height', heightValue);
      el.style.setProperty('--basemap-map-aspect-ratio', 'unset');
    } else {
      el.style.removeProperty('--basemap-map-height');
      el.style.removeProperty('--basemap-map-aspect-ratio');
    }
  }, [width, height]);

  useEffect(() => {
    const el = containerWrapperRef.current;
    if (!el) return;

    if (el.clientHeight && el.clientWidth) {
      setContainerReady(true);
      return;
    }

    const observer = new ResizeObserver(() => {
      if (el.clientHeight && el.clientWidth) {
        setContainerReady(true);
        observer.disconnect();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const mapContainerRef = useRef<any>(null);

  // react-leaflet doesn't clean up the Leaflet instance on StrictMode/remount ->
  // "Map container is already initialized"; remove it explicitly on unmount.
  useEffect(() => {
    return () => {
      try {
        mapContainerRef.current?.remove?.();
      } catch (e) {
        /* already cleaned up */
      }
      mapContainerRef.current = null;
    };
  }, []);

  // Keyboard/single-pointer alternative to dragging + placing (WCAG 2.1.1, 2.5.7)
  const PAN_STEP_PX = 100;
  const panMapBy = (x: number, y: number) => {
    mapContainerRef.current?.panBy([x, y], { animate: true });
  };
  const canPlaceViaKeyboard = typeof onClick === 'function';
  const [placeMessage, setPlaceMessage] = useState('');
  const [controlsOpen, setControlsOpen] = useState(false);
  const controlsPanelId = useId();
  const controlsToggleRef = useRef<HTMLButtonElement>(null);
  const controlsToggleName = canPlaceViaKeyboard
    ? 'Kaart verschuiven of marker plaatsen'
    : 'Kaart verschuiven';
  const mapInstructionsId = useId();
  const controlsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!controlsOpen) return;

    const handleDocumentEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setControlsOpen(false);
      if (controlsRef.current?.contains(document.activeElement)) {
        controlsToggleRef.current?.focus();
      }
    };

    document.addEventListener('keydown', handleDocumentEscape);
    return () => {
      document.removeEventListener('keydown', handleDocumentEscape);
    };
  }, [controlsOpen]);
  const placeAtCenter = () => {
    const map = mapContainerRef.current;
    if (!map || typeof onClick !== 'function') return;
    const center = map.getCenter();
    const areaLatLngs = normalizeAreaLocations(area || []);
    const isInArea =
      !(area && area.length) || isPointInArea(areaLatLngs, center);
    onClick({ latlng: center, isInArea } as any, map);
    setPlaceMessage(
      isInArea
        ? 'Marker geplaatst op het midden van de kaart.'
        : 'Hier kun je geen marker plaatsen. Verschuif de kaart tot het kruisje binnen het gemarkeerde gebied valt.'
    );
  };

  return (
    <>
      {(mapDataLayers.length > 0 ||
        (Array.isArray(customLegend) && customLegend.length > 0)) && (
        <ul className="legend osc-map-legend">
          {mapDataLayers.map((layer) => (
            <li key={layer.id} className="legend-item">
              <label className="legend-label">
                {showOnOffButtons && (
                  <input
                    type="checkbox"
                    checked={!!activeLayers[layer.id]}
                    onChange={() => toggleLayer(layer.id)}
                  />
                )}
                <div className="legend-info">
                  {layer.icon && layer.icon[0] && layer.icon[0].url ? (
                    <img
                      src={layer.icon[0].url}
                      alt="Layer icon"
                      className="legend-icon"
                    />
                  ) : layer.layer?.features?.some(
                      (f: any) => f?.geometry?.type === 'LineString'
                    ) ? (
                    <img
                      src={generateLineStyleSVG(layer.layer.features)}
                      alt="Layer line preview"
                      className="legend-icon legend-icon--line"
                    />
                  ) : null}
                  <span>{layer.name || 'Naamloze laag'}</span>
                </div>
              </label>
            </li>
          ))}
          {Array.isArray(customLegend) &&
            customLegend.map((item: any, index: number) => (
              <li key={`custom-legend-${index}`} className="legend-item">
                <div className="legend-label">
                  <div className="legend-info">
                    {item.icon ? (
                      <img
                        src={item.icon}
                        alt={item.label}
                        className="legend-icon"
                      />
                    ) : item.color ? (
                      <img
                        src={generateColorSwatchSVG(item.color)}
                        alt=""
                        className="legend-icon"
                      />
                    ) : null}
                    <span>{item.label}</span>
                  </div>
                </div>
              </li>
            ))}
        </ul>
      )}
      <button
        type="button"
        className="osc-map-skip-link"
        onClick={() => focusFirstTabbableAfter(skipTargetRef.current)}>
        Sla kaart over
      </button>
      <div className="map-container osc-map" ref={containerWrapperRef}>
        <p id={mapInstructionsId} className="sr-only">
          Verschuif de kaart met de pijltjestoetsen wanneer de kaart focus
          heeft. Gebruik de knop {controlsToggleName} om de kaart met losse
          knoppen te bedienen.
        </p>
        {containerReady && (
          <MapContainer
            ref={mapContainerRef}
            center={[definedCenterPoint.lat, definedCenterPoint.lng]}
            className="osc-base-map-widget-container"
            id={`osc-base-map-${mapId}`}
            scrollWheelZoom={scrollWheelZoom}
            zoom={zoom}>
            <MapConsumer mapId={mapId} />
            <MapAccessibleName
              label={props?.mapAriaLabel?.trim() || 'Interactieve kaart'}
              describedBy={mapInstructionsId}
            />
            <PanToLocation location={panToLocation} />
            <InvalidateSizeOnResize />
            <MapInteraction isTouch={isTouchDevice} />
            <AutoZoom
              autoZoomAndCenter={autoZoomAndCenter}
              area={area}
              areaId={areaId}
              markers={currentMarkers}
              center={center}
              zoomAfterInit={zoomAfterInit}
              customPolygonIds={customPolygon?.map((p: { id: number }) => p.id)}
              projectId={props.projectId}
              api={props.api}
            />

            <TileLayer {...tileLayerProps} />

            {area && area.length ? (
              <Area
                area={renderArea ?? area}
                areas={adminOnlyPolygons ?? customPolygon ?? []}
                areaPolygonStyle={areaPolygonStyle}
                showHiddenPolygonsForAdmin={!!props.showHiddenPolygonsForAdmin}
                {...props}
              />
            ) : null}

            {currentPolyLines &&
              currentPolyLines.length > 0 &&
              currentPolyLines.map((polyLine, i) => {
                return (
                  <Polyline
                    key={`polyline-${i}`}
                    positions={polyLine.positions}
                    pathOptions={polyLine.style}
                  />
                );
              })}

            {!!currentMarkers &&
              currentMarkers.length > 0 &&
              currentMarkers.map((data) => {
                if (data.isClustered) {
                  clusterMarkers.push(data);
                } else if (data.lat && data.lng) {
                  return (
                    <Marker
                      {...props}
                      {...data}
                      key={`marker-${data.markerId || data.lat + data.lng}`}
                    />
                  );
                }
              })}

            {clusterMarkers.length > 0 && (
              <MarkerClusterGroup
                {...props}
                {...clustering}
                categorize={categorize}
                markers={clusterMarkers}
              />
            )}

            <MapEventsListener
              area={area}
              onClick={(e, map) =>
                onClick && onClick({ ...e, isInArea: e.isInArea }, map)
              }
              onMarkerClick={onMarkerClick}
            />

            {/* Marker set markers with popup support */}
            {Array.isArray(markerSetsConfig) &&
              markerSetsConfig.length > 0 &&
              Array.isArray(allMarkerSets) &&
              allMarkerSets.length > 0 &&
              markerSetsConfig.map((config: any) => {
                const found = allMarkerSets.find(
                  (ms: any) => ms.id === config.id
                );
                if (!found || !Array.isArray(found.markers)) return null;
                return (
                  <React.Fragment key={`ms-group-${found.id}`}>
                    {found.markers.map((m: any, mIdx: number) => {
                      if (m.lat == null || m.lng == null) return null;
                      const icon = m.icon
                        ? L.icon({
                            iconUrl: m.icon,
                            iconSize: [30, 40],
                            iconAnchor: [15, 40],
                            popupAnchor: [0, -40],
                            className: 'custom-image-icon',
                          })
                        : MarkerIcon({ icon: { color: m.color || '#555588' } });
                      const target = m.openInNewTab ? '_blank' : '_self';
                      const btnText = m.buttonText || 'Lees verder';
                      // Validate inline so the sanitisation is visible at the
                      // call-site: only http/https/mailto survive, and we use
                      // the serialised URL rather than the raw input.
                      let safeUrl = '';
                      if (m.url) {
                        try {
                          const parsed = new URL(m.url, window.location.origin);
                          if (
                            ['http:', 'https:', 'mailto:'].includes(
                              parsed.protocol
                            )
                          ) {
                            safeUrl = parsed.href;
                          }
                        } catch {
                          safeUrl = '';
                        }
                      }

                      const safeImage =
                        m.image && isSafeUrl(m.image) ? m.image : '';
                      const linkElement = safeUrl ? (
                        <a
                          className="pop-up-link"
                          href={safeUrl}
                          target={target}
                          rel={
                            m.openInNewTab ? 'noopener noreferrer' : undefined
                          }>
                          {btnText}
                        </a>
                      ) : null;
                      const caption =
                        m.title || linkElement ? (
                          <>
                            {m.title && (
                              <span className="osc-marker-lightbox-title">
                                {m.title}
                              </span>
                            )}
                            {linkElement}
                          </>
                        ) : undefined;

                      const isDirect = markerInteractionType === 'direct';

                      return (
                        <LeafletMarkerComponent
                          key={`ms-${found.id}-${mIdx}`}
                          position={[m.lat, m.lng]}
                          icon={icon}
                          eventHandlers={
                            isDirect && safeUrl
                              ? {
                                  click: () => {
                                    window.open(safeUrl, target);
                                  },
                                }
                              : {}
                          }>
                          {!isDirect &&
                            (m.title ||
                              m.description ||
                              safeUrl ||
                              safeImage) && (
                              <Popup
                                className="leaflet-popup"
                                {...(safeImage ? { minWidth: 280 } : {})}>
                                {safeImage && (
                                  <ClickableImage
                                    clickable
                                    src={safeImage}
                                    alt={m.imageAlt || ''}
                                    caption={caption}
                                    label={
                                      m.imageAlt
                                        ? `Vergroot afbeelding: ${m.imageAlt}`
                                        : 'Vergroot afbeelding'
                                    }>
                                    <img
                                      className="osc-marker-popup-image"
                                      src={safeImage}
                                      alt=""
                                    />
                                    <span
                                      className="osc-marker-popup-zoom"
                                      aria-hidden="true">
                                      Vergroot
                                    </span>
                                  </ClickableImage>
                                )}
                                {m.title && (
                                  <h3 className="utrecht-heading-3">
                                    {m.title}
                                  </h3>
                                )}
                                {m.description && <p>{m.description}</p>}
                                {linkElement}
                              </Popup>
                            )}
                        </LeafletMarkerComponent>
                      );
                    })}
                  </React.Fragment>
                );
              })}

            {locationProx &&
              locationProx.lat &&
              locationProx.lng &&
              !!locationProx.proximity && (
                <Circle
                  center={[
                    parseFloat(locationProx.lat),
                    parseFloat(locationProx.lng),
                  ]}
                  radius={locationProx.proximity * 1000}
                  pathOptions={{
                    color: '#0077ff',
                    fillColor: '#0077ff',
                    fillOpacity: 0.1,
                    weight: 2,
                    dashArray: '4 4',
                  }}
                />
              )}
          </MapContainer>
        )}

        {/* Crosshair shows where "Marker plaatsen" will land (2.1.1) */}
        {controlsOpen && canPlaceViaKeyboard && (
          <div className="osc-map-crosshair" aria-hidden="true">
            <span />
          </div>
        )}

        {/* Single-pointer/keyboard pan buttons (2.5.7) + place button (2.1.1) */}
        <div
          className="osc-map-controls"
          role="group"
          aria-label="Kaartbediening"
          ref={controlsRef}>
          <button
            type="button"
            ref={controlsToggleRef}
            className="osc-map-controls-toggle"
            aria-expanded={controlsOpen}
            aria-controls={controlsPanelId}
            aria-label={controlsToggleName}
            onClick={() => setControlsOpen((open) => !open)}>
            <span aria-hidden="true">
              {controlsOpen ? (
                '×'
              ) : (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  focusable="false">
                  <path d="M12 1.5 15.5 6h-7L12 1.5zM12 22.5 8.5 18h7L12 22.5zM1.5 12 6 8.5v7L1.5 12zM22.5 12 18 15.5v-7L22.5 12z" />
                  <rect x="10.4" y="10.4" width="3.2" height="3.2" rx="1" />
                </svg>
              )}
            </span>
          </button>
          {controlsOpen && (
            <div id={controlsPanelId} className="osc-map-controls-panel">
              <div className="osc-map-compass">
                <button
                  type="button"
                  className="osc-map-pan osc-map-pan--up"
                  aria-label="Kaart naar boven verplaatsen"
                  onClick={() => panMapBy(0, -PAN_STEP_PX)}>
                  <span aria-hidden="true">↑</span>
                </button>
                <button
                  type="button"
                  className="osc-map-pan osc-map-pan--left"
                  aria-label="Kaart naar links verplaatsen"
                  onClick={() => panMapBy(-PAN_STEP_PX, 0)}>
                  <span aria-hidden="true">←</span>
                </button>
                <button
                  type="button"
                  className="osc-map-pan osc-map-pan--right"
                  aria-label="Kaart naar rechts verplaatsen"
                  onClick={() => panMapBy(PAN_STEP_PX, 0)}>
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  className="osc-map-pan osc-map-pan--down"
                  aria-label="Kaart naar onderen verplaatsen"
                  onClick={() => panMapBy(0, PAN_STEP_PX)}>
                  <span aria-hidden="true">↓</span>
                </button>
              </div>
              {canPlaceViaKeyboard && (
                <button
                  type="button"
                  className="osc-map-place-comment"
                  onClick={placeAtCenter}>
                  Marker plaatsen
                  {/* The visible text says what happens, the sr-only addition
                  says where, since the crosshair is hidden from AT. The
                  accessible name contains the visible text, so 2.5.3 still passes. */}
                  <span className="sr-only"> op het midden van de kaart</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {/* Outside .osc-map: it has a fixed height/aspect-ratio, so a message
          inside it would push the map away or get clipped */}
      <div aria-live="polite" role="status" className="osc-map-status">
        {placeMessage}
      </div>
      <div ref={skipTargetRef} tabIndex={-1} className="osc-map-skip-target" />
    </>
  );
};

type MapEventsListenerProps = {
  area?:
    | Array<LocationType>
    | Array<Array<LocationType>>
    | Array<Array<Array<LocationType>>>;
  onClick?: (e: LeafletMouseEvent & { isInArea: boolean }, map: object) => void;
  onMarkerClick?: (e: LeafletMouseEvent, map: any) => void;
};

function MapEventsListener({
  area = [],
  onClick = undefined,
  onMarkerClick = undefined,
}: MapEventsListenerProps) {
  const map = useMapEvents({
    load: () => {
      console.log('ONLOAD');
    },
    click: (e: LeafletMouseEvent) => {
      const targetElement = e.originalEvent.target as HTMLElement;
      const isMarkerClick = targetElement.closest('.leaflet-marker-icon');

      if (isMarkerClick && onMarkerClick) {
        let customEvent = new CustomEvent('osc-marker-click', { detail: e });
        window.dispatchEvent(customEvent);

        onMarkerClick(e, map);

        return;
      }

      const areaLatLngs = normalizeAreaLocations(area);
      let isInArea =
        !(area && area.length) || isPointInArea(areaLatLngs, e.latlng);

      let customEvent = new CustomEvent('osc-map-click', {
        detail: { ...e, isInArea },
      });
      window.dispatchEvent(customEvent);

      if (onClick) {
        if (typeof onClick === 'string') {
          const resolvedFunction = globalThis[onClick];
          if (typeof resolvedFunction === 'function') {
            onClick = resolvedFunction;
          } else {
            console.warn(`Function ${onClick} is not defined on globalThis.`);
            return;
          }
        }

        onClick({ ...e, isInArea }, map);
      }
    },
  });

  return null;
}

BaseMap.loadWidget = loadWidget;
export { BaseMap };
