import { Image, StyleSheet, View } from "react-native";

type Props = {
  children: React.ReactNode;
  position?: "top" | "center";
};

export function ScreenBackground({ children, position = "top" }: Props) {
  return (
    <View style={styles.root}>
      <Image
        source={require("../assets/images/logo.png")}
        style={position === "center" ? styles.watermarkCenter : styles.watermarkTop}
        resizeMode="contain"
        fadeDuration={0}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  watermarkTop: {
    position: "absolute",
    width: "80%",
    height: "80%",
    top: "-8%",
    left: "10%",
    opacity: 0.06,
  },
  watermarkCenter: {
    position: "absolute",
    width: "80%",
    height: "80%",
    top: "10%",
    left: "10%",
    opacity: 0.06,
  },
});
