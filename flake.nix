{
  description = "Retry RPG : serveur local et environnement de test";

  inputs = {
    nixpkgs.url = "https://channels.nixos.org/nixpkgs-unstable/nixexprs.tar.zst";
  };

  outputs =
    { nixpkgs, ... }:
    let
      forAllSystems =
        f:
        nixpkgs.lib.genAttrs [ "x86_64-linux" "aarch64-linux" "aarch64-darwin" ] (
          system: f nixpkgs.legacyPackages.${system}
        );

      # Navigateurs fournis par Nix : ceux que télécharge Playwright ne tournent pas sur NixOS.
      # Leur version doit correspondre à celle de @playwright/test (package.json).
      playwrightEnv = pkgs: {
        PLAYWRIGHT_BROWSERS_PATH = "${pkgs.playwright-driver.browsers}";
        PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1";
        PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = "true";
      };
    in
    {
      # nix develop
      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = [
            pkgs.nodejs
            pkgs.python3
          ];
          env = playwrightEnv pkgs;
        };
      });

      apps = forAllSystems (
        pkgs:
        let
          app = description: script: {
            type = "app";
            program = pkgs.lib.getExe script;
            meta = { inherit description; };
          };

          # Sert la copie de travail, pour tester les modifications sans reconstruire.
          serve = pkgs.writeShellApplication {
            name = "retry-rpg";
            runtimeInputs = [
              pkgs.python3
              pkgs.git
            ];
            text = ''
              cd "$(git rev-parse --show-toplevel)"
              port="''${PORT:-8080}"
              echo "Retry RPG : http://localhost:$port (Ctrl+C pour arrêter)"
              exec python3 -m http.server "$port" --bind 127.0.0.1
            '';
          };

          test = pkgs.writeShellApplication {
            name = "retry-rpg-test";
            runtimeInputs = [
              pkgs.nodejs
              pkgs.python3
              pkgs.git
            ];
            runtimeEnv = playwrightEnv pkgs;
            text = ''
              cd "$(git rev-parse --show-toplevel)"
              [ -x node_modules/.bin/playwright ] || npm install
              exec npm test -- "$@"
            '';
          };
        in
        {
          # nix run
          default = app "Lance le jeu en local" serve;
          # nix run .#test
          test = app "Lance les tests Playwright" test;
        }
      );
    };
}
