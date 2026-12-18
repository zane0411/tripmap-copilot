import type { CoordSystem } from '../types/trip';

export interface LatLng {
  lat: number;
  lng: number;
}

const PI = Math.PI;
const X_PI = (Math.PI * 3000.0) / 180.0;
const EARTH_A = 6378245.0; // 克拉索夫斯基椭球长半轴
const EARTH_EE = 0.00669342162296594323; // 偏心率平方

/**
 * 粗略判断坐标是否位于中国大陆及港澳以外（境外不做火星坐标偏移）
 * 注：中国大陆境内的 Google Maps 街道底图实际同样采用 GCJ-02，海外地区为标准 WGS-84
 */
export function isOutOfChina(lat: number, lng: number): boolean {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271;
}

function transformLat(lng: number, lat: number): number {
  let ret =
    -100.0 +
    2.0 * lng +
    3.0 * lat +
    0.2 * lat * lat +
    0.1 * lng * lat +
    0.2 * Math.sqrt(Math.abs(lng));
  ret +=
    ((20.0 * Math.sin(6.0 * lng * PI) + 20.0 * Math.sin(2.0 * lng * PI)) * 2.0) /
    3.0;
  ret +=
    ((20.0 * Math.sin(lat * PI) + 40.0 * Math.sin((lat / 3.0) * PI)) * 2.0) /
    3.0;
  ret +=
    ((160.0 * Math.sin((lat / 12.0) * PI) + 320.0 * Math.sin((lat * PI) / 30.0)) *
      2.0) /
    3.0;
  return ret;
}

function transformLng(lng: number, lat: number): number {
  let ret =
    300.0 +
    lng +
    2.0 * lat +
    0.1 * lng * lng +
    0.1 * lng * lat +
    0.1 * Math.sqrt(Math.abs(lng));
  ret +=
    ((20.0 * Math.sin(6.0 * lng * PI) + 20.0 * Math.sin(2.0 * lng * PI)) * 2.0) /
    3.0;
  ret +=
    ((20.0 * Math.sin(lng * PI) + 40.0 * Math.sin((lng / 3.0) * PI)) * 2.0) /
    3.0;
  ret +=
    ((150.0 * Math.sin((lng / 12.0) * PI) + 300.0 * Math.sin((lng / 30.0) * PI)) *
      2.0) /
    3.0;
  return ret;
}

/** WGS-84 (Google 海外 / GPS) -> GCJ-02 (高德 / 腾讯) */
export function wgs84ToGcj02(lat: number, lng: number): LatLng {
  if (isOutOfChina(lat, lng)) {
    return { lat, lng };
  }
  let dLat = transformLat(lng - 105.0, lat - 35.0);
  let dLng = transformLng(lng - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * PI;
  let magic = Math.sin(radLat);
  magic = 1 - EARTH_EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);

  dLat = (dLat * 180.0) / (((EARTH_A * (1 - EARTH_EE)) / (magic * sqrtMagic)) * PI);
  dLng = (dLng * 180.0) / ((EARTH_A / sqrtMagic) * Math.cos(radLat) * PI);

  return { lat: lat + dLat, lng: lng + dLng };
}

/** GCJ-02 -> WGS-84（5 轮迭代逼近，逆向转换误差小于 0.01 米） */
export function gcj02ToWgs84(lat: number, lng: number): LatLng {
  if (isOutOfChina(lat, lng)) {
    return { lat, lng };
  }
  let wgsLat = lat;
  let wgsLng = lng;
  for (let i = 0; i < 5; i++) {
    const gcj = wgs84ToGcj02(wgsLat, wgsLng);
    wgsLat += lat - gcj.lat;
    wgsLng += lng - gcj.lng;
  }
  return { lat: wgsLat, lng: wgsLng };
}

/** GCJ-02 -> BD-09 (百度地图) */
export function gcj02ToBd09(lat: number, lng: number): LatLng {
  const z = Math.sqrt(lng * lng + lat * lat) + 0.00002 * Math.sin(lat * X_PI);
  const theta = Math.atan2(lat, lng) + 0.000003 * Math.cos(lng * X_PI);
  return {
    lat: z * Math.sin(theta) + 0.006,
    lng: z * Math.cos(theta) + 0.0065,
  };
}

/** BD-09 -> GCJ-02 */
export function bd09ToGcj02(lat: number, lng: number): LatLng {
  const x = lng - 0.0065;
  const y = lat - 0.006;
  const z = Math.sqrt(x * x + y * y) - 0.00002 * Math.sin(y * X_PI);
  const theta = Math.atan2(y, x) - 0.000003 * Math.cos(x * X_PI);
  return {
    lat: z * Math.sin(theta),
    lng: z * Math.cos(theta),
  };
}

/** 统一坐标系转换入口 */
export function convertCoord(
  lat: number,
  lng: number,
  from: CoordSystem,
  to: CoordSystem,
): LatLng {
  if (from === to) {
    return { lat, lng };
  }

  // 先归一化为 GCJ-02 作为中转桥
  const gcj: LatLng =
    from === 'WGS84'
      ? wgs84ToGcj02(lat, lng)
      : from === 'BD09'
        ? bd09ToGcj02(lat, lng)
        : { lat, lng };

  if (to === 'GCJ02') return gcj;
  if (to === 'WGS84') return gcj02ToWgs84(gcj.lat, gcj.lng);
  return gcj02ToBd09(gcj.lat, gcj.lng);
}
