import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { Text, type TextProps } from "react-native";
import { formatCurrency } from "../utils/currency";

export function MoneyText({
  value,
  style,
  ...props
}: TextProps & { value: string | number }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    void AsyncStorage.getItem("finora.hideValues").then((value) =>
      setHidden(value === "true"),
    );
  }, []);
  return (
    <Text {...props} style={style}>
      {formatCurrency(value, hidden)}
    </Text>
  );
}
