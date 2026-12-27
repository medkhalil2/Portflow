import { VesselType } from '@port-management/shared';

export interface ShipMediaInfo {
  src: string;
  alt: string;
  label: string;
}

const SHIP_MEDIA_MAP: Record<VesselType, ShipMediaInfo> = {
  CONTAINER: {
    src: 'assets/images/ships/container-ship.jpg',
    alt: 'Container ship at sea',
    label: 'Container Ship',
  },
  BULK_CARRIER: {
    src: 'assets/images/ships/bulk-carrier.jpg',
    alt: 'Dry bulk carrier vessel',
    label: 'Bulk Carrier',
  },
  TANKER: {
    src: 'assets/images/ships/bulk-carrier.jpg',
    alt: 'Oil and chemical tanker vessel',
    label: 'Tanker',
  },
  RO_RO: {
    src: 'assets/images/ships/container-ship.jpg',
    alt: 'Roll-on/roll-off cargo vessel',
    label: 'Ro-Ro Carrier',
  },
  GENERAL_CARGO: {
    src: 'assets/images/ships/general-cargo.jpg',
    alt: 'General cargo ship',
    label: 'General Cargo',
  },
  CRUISE: {
    src: 'assets/images/ships/cruise-ship.jpg',
    alt: 'Ocean passenger cruise ship',
    label: 'Cruise Liner',
  },
  OTHER: {
    src: 'assets/images/ships/general-cargo.jpg',
    alt: 'Commercial maritime vessel',
    label: 'Commercial Vessel',
  },
};

/**
 * Returns the ship photograph metadata for a given vessel type.
 */
export function getShipMedia(type?: VesselType | string | null): ShipMediaInfo {
  if (type && type in SHIP_MEDIA_MAP) {
    return SHIP_MEDIA_MAP[type as VesselType];
  }
  return SHIP_MEDIA_MAP.OTHER;
}
