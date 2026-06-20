import { Compass, LocateFixed, MapPin, Navigation } from "lucide-react-native";
import React, { useMemo } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

type Props = {
  centerCoordinate: [number, number];
  onRecenter?: () => void;
  onCompass?: () => void;
};

const zoom = 15;
const tileColumns = 3;
const tileRows = 4;

function lonToTileX(lon: number, tileZoom: number) {
  return Math.floor(((lon + 180) / 360) * 2 ** tileZoom);
}

function latToTileY(lat: number, tileZoom: number) {
  const latRad = (lat * Math.PI) / 180;
  return Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) *
      2 ** tileZoom,
  );
}

export default function RealisticMapFallback({
  centerCoordinate,
  onRecenter,
  onCompass,
}: Props) {
  const tiles = useMemo(() => {
    const [lon, lat] = centerCoordinate;
    const centerX = lonToTileX(lon, zoom);
    const centerY = latToTileY(lat, zoom);
    const startX = centerX - Math.floor(tileColumns / 2);
    const startY = centerY - Math.floor(tileRows / 2);

    return Array.from({ length: tileRows }).map((_, row) =>
      Array.from({ length: tileColumns }).map((__, col) => ({
        id: `${row}-${col}`,
        uri: `https://tile.openstreetmap.org/${zoom}/${startX + col}/${startY + row}.png`,
      })),
    );
  }, [centerCoordinate]);

  return (
    <View className="flex-1 overflow-hidden bg-muted">
      <View className="absolute inset-0">
        {tiles.map((row) => (
          <View key={row[0]?.id} className="flex-1 flex-row">
            {row.map((tile) => (
              <Image
                key={tile.id}
                accessibilityIgnoresInvertColors
                source={{ uri: tile.uri }}
                style={styles.tile}
              />
            ))}
          </View>
        ))}
      </View>

      <View className="absolute inset-0 bg-primary/5" pointerEvents="none" />
      <View className="absolute left-[18%] top-[46%] h-2 w-[64%] rotate-[-18deg] bg-primary/25" />
      <View className="absolute left-[23%] top-[49%] h-1 w-[54%] rotate-[-18deg] bg-primary" />
      <View className="absolute left-[62%] top-[32%] h-24 w-24 border border-accent/60 bg-accent/10" />

      <View className="absolute left-4 top-4 border border-primary bg-card/95 px-3 py-2 shadow-sm shadow-primary/10">
        <Text className="font-poppins text-[10px] uppercase text-muted-foreground">
          Route index
        </Text>
        <View className="mt-1 flex-row items-center gap-2">
          <Navigation size={16} color="#3F7B74" />
          <Text className="font-poppins-semibold text-sm text-foreground">
            North Market Passage
          </Text>
        </View>
      </View>

      <View className="absolute right-4 top-20 gap-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Recenter realistic map"
          className="h-11 w-11 items-center justify-center border border-primary bg-card/95 shadow-sm shadow-primary/10"
          onPress={onRecenter}
        >
          <LocateFixed size={20} color="#9E3B5A" />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reset map compass"
          className="h-11 w-11 items-center justify-center border border-primary bg-card/95 shadow-sm shadow-primary/10"
          onPress={onCompass}
        >
          <Compass size={20} color="#9E3B5A" />
        </Pressable>
      </View>

      <View className="absolute left-1/2 top-1/2 -ml-5 -mt-10 items-center">
        <View className="h-10 w-10 items-center justify-center rounded-none border-4 border-white bg-primary shadow-md shadow-primary/30">
          <MapPin size={20} color="#FFFFFF" />
        </View>
      </View>

      <View className="absolute bottom-4 left-4 right-4 border border-primary bg-card/95 p-4 shadow-lg shadow-primary/20">
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1">
            <Text className="font-poppins text-[10px] uppercase text-muted-foreground">
              Field note
            </Text>
            <Text className="font-poppins-semibold text-base text-foreground">
              Live route held
            </Text>
            <Text className="mt-1 font-poppins text-sm text-muted-foreground">
              Sparse location, clear roads, and a visible marker.
            </Text>
          </View>
          <View className="border border-secondary bg-secondary px-3 py-2">
            <Text className="font-poppins-semibold text-xs text-secondary-foreground">
              5 min
            </Text>
          </View>
        </View>
      </View>

      <Text className="absolute bottom-1 right-2 font-poppins text-[10px] text-muted-foreground">
        © OpenStreetMap contributors
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
  },
});
