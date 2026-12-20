"""Dense autoencoder with three ReLU layers and a linear output."""
from dataclasses import dataclass

import numpy as np
from safetensors.numpy import load


def forward(x, weights):
    activations = [x]
    for i in range(4):
        x = x @ weights[f"w{i}"] + weights[f"b{i}"]
        activations.append(np.maximum(x, 0) if i < 3 else x)
        x = activations[-1]
    return activations


@dataclass
class LoadedAnomalyModel:
    weights: dict[str, np.ndarray]
    threshold: float
    feature_names: list[str]
    mean: np.ndarray
    std: np.ndarray

    @classmethod
    def from_bytes(cls, data, meta):
        return cls(load(data), meta["threshold"], meta["feature_names"],
                   np.asarray(meta["mean"]), np.asarray(meta["std"]))

    def errors(self, normalized):
        reconstructed = forward(normalized, self.weights)[-1]
        return np.mean((normalized - reconstructed) ** 2, axis=1)
