package com.sherycraft.auth;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.inject.Inject;
import com.velocitypowered.api.event.Subscribe;
import com.velocitypowered.api.event.connection.DisconnectEvent;
import com.velocitypowered.api.event.connection.PostLoginEvent;
import com.velocitypowered.api.event.connection.PluginMessageEvent;
import com.velocitypowered.api.event.proxy.ProxyInitializeEvent;
import com.velocitypowered.api.plugin.Plugin;
import com.velocitypowered.api.proxy.Player;
import com.velocitypowered.api.proxy.ProxyServer;
import com.velocitypowered.api.proxy.server.RegisteredServer;
import com.velocitypowered.api.proxy.server.ServerInfo;
import com.velocitypowered.api.proxy.messages.MinecraftChannelIdentifier;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import org.slf4j.Logger;

import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

@Plugin(id = "sherycraft-auth-proxy", name = "SheryCraft Auth Proxy", version = "1.0", description = "Custom JWT authentication proxy for SheryCraft")
public class SheryCraftAuthPlugin {

    private final ProxyServer server;
    private final Logger logger;
    private final HttpClient httpClient;
    
    private final Set<String> authenticatedPlayers = ConcurrentHashMap.newKeySet();
    public static final MinecraftChannelIdentifier AUTH_CHANNEL = MinecraftChannelIdentifier.create("sherycraft", "auth");
    private static final String BACKEND_VERIFY_URL = "http://localhost:4000/api/internal/velocity/verify";
    private static final String INTERNAL_API_KEY = "sherycraft_internal_dev_key";

    @Inject
    public SheryCraftAuthPlugin(ProxyServer server, Logger logger) {
        this.server = server;
        this.logger = logger;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }

    @Subscribe
    public void onProxyInitialization(ProxyInitializeEvent event) {
        server.getChannelRegistrar().register(AUTH_CHANNEL);
        logger.info("SheryCraft Auth Proxy initialized. Waiting for JWT tokens on sherycraft:auth");
    }

    @Subscribe
    public void onPostLogin(PostLoginEvent event) {
        Player player = event.getPlayer();
        
        // Start a 4-second timeout. If they don't authenticate by then, kick them.
        server.getScheduler().buildTask(this, () -> {
            if (!authenticatedPlayers.contains(player.getUsername())) {
                logger.warn("Player {} failed to send auth token within timeout.", player.getUsername());
                player.disconnect(Component.text("Authentication timeout. Please use the official launcher.", NamedTextColor.RED));
            }
        }).delay(4, TimeUnit.SECONDS).schedule();
    }

    @Subscribe
    public void onDisconnect(DisconnectEvent event) {
        authenticatedPlayers.remove(event.getPlayer().getUsername());
    }

    @Subscribe
    public void onPluginMessage(PluginMessageEvent event) {
        if (!event.getIdentifier().equals(AUTH_CHANNEL)) {
            return;
        }

        // We only care about messages coming from the client (Player)
        if (!(event.getSource() instanceof Player)) {
            return;
        }

        event.setResult(PluginMessageEvent.ForwardResult.handled());

        Player player = (Player) event.getSource();
        String token = new String(event.getData(), StandardCharsets.UTF_8);

        // Run HTTP verification async so we don't block the proxy
        server.getScheduler().buildTask(this, () -> {
            JsonObject authResult = verifyTokenWithBackend(token, player.getUsername());
            if (authResult.has("valid") && authResult.get("valid").getAsBoolean()) {
                authenticatedPlayers.add(player.getUsername());
                logger.info("Player {} successfully authenticated via custom launcher JWT.", player.getUsername());
                
                if (authResult.has("targetIp") && !authResult.get("targetIp").isJsonNull() &&
                    authResult.has("targetPort") && !authResult.get("targetPort").isJsonNull()) {
                    
                    String ip = authResult.get("targetIp").getAsString();
                    int port = authResult.get("targetPort").getAsInt();
                    String name = authResult.has("targetName") && !authResult.get("targetName").isJsonNull() 
                                    ? authResult.get("targetName").getAsString().replaceAll("[^a-zA-Z0-9_-]", "") 
                                    : "server_" + System.currentTimeMillis();
                    
                    player.sendMessage(Component.text("Authentication successful! Connecting to " + name + "...", NamedTextColor.GREEN));
                    
                    ServerInfo serverInfo = new ServerInfo(name, new InetSocketAddress(ip, port));
                    RegisteredServer target = server.getServer(name).orElse(null);
                    if (target == null) {
                        target = server.registerServer(serverInfo);
                    }
                    
                    player.createConnectionRequest(target).connect().thenAccept(result -> {
                        if (!result.isSuccessful()) {
                            player.sendMessage(Component.text("Failed to connect to the server.", NamedTextColor.RED));
                        }
                    });
                } else {
                    player.sendMessage(Component.text("Authentication successful!", NamedTextColor.GREEN));
                }
            } else {
                logger.warn("Player {} provided invalid token.", player.getUsername());
                player.disconnect(Component.text("Invalid launcher session. Please log in again.", NamedTextColor.RED));
            }
        }).schedule();
    }

    private JsonObject verifyTokenWithBackend(String token, String expectedUsername) {
        JsonObject result = new JsonObject();
        result.addProperty("valid", false);

        try {
            String jsonPayload = String.format("{\"token\":\"%s\"}", token.replace("\"", "\\\""));
            
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(BACKEND_VERIFY_URL))
                    .header("Content-Type", "application/json")
                    .header("x-internal-api-key", INTERNAL_API_KEY)
                    .POST(HttpRequest.BodyPublishers.ofString(jsonPayload))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            
            if (response.statusCode() == 200) {
                JsonObject json = JsonParser.parseString(response.body()).getAsJsonObject();
                if (json.has("valid") && json.get("valid").getAsBoolean()) {
                    String tokenUsername = json.get("username").getAsString();
                    if (tokenUsername.equalsIgnoreCase(expectedUsername)) {
                        return json;
                    } else {
                        logger.warn("Token username '{}' does not match player username '{}'", tokenUsername, expectedUsername);
                    }
                } else {
                    logger.warn("Token invalid: {}", json.has("reason") ? json.get("reason").getAsString() : "unknown");
                }
            } else {
                logger.error("Backend auth verification returned status {}", response.statusCode());
            }
        } catch (Exception e) {
            logger.error("Failed to verify auth token with backend", e);
        }
        return result;
    }
}
