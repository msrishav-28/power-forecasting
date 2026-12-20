"""Train with weekly RUL windows from every asset."""
from train_models_fast import train


if __name__ == "__main__":
    train(fast=False)
