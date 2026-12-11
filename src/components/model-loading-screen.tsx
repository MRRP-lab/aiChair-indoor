import { StyleSheet, Text, View } from "react-native";

export default function ModelLoadingScreen({ progress }: { progress: number }) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Preparing person detection</Text>
      <Text style={styles.progress}>
        Downloading vision model: {Math.round(progress)}%
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    backgroundColor: "#101820",
    flex: 1,
    justifyContent: "center",
    padding: 24,
  },
  title: {
    color: "#f4f7fa",
    fontSize: 20,
    fontWeight: "700",
  },
  progress: {
    color: "#afbbc5",
    fontSize: 15,
    marginTop: 12,
  },
});
