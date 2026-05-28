package com.sherycraft.queue;

import com.google.inject.Inject;
import com.velocitypowered.api.event.Subscribe;
import com.velocitypowered.api.event.proxy.ProxyInitializeEvent;
import net.elytrium.limboapi.api.event.LoginLimboRegisterEvent;
import com.velocitypowered.api.plugin.Plugin;
import com.velocitypowered.api.proxy.Player;
import com.velocitypowered.api.proxy.ProxyServer;
import com.velocitypowered.api.proxy.server.RegisteredServer;
import net.elytrium.limboapi.api.Limbo;
import net.elytrium.limboapi.api.LimboFactory;
import net.elytrium.limboapi.api.LimboSessionHandler;
import net.elytrium.limboapi.api.chunk.Dimension;
import net.elytrium.limboapi.api.chunk.VirtualWorld;
import net.elytrium.limboapi.api.player.LimboPlayer;
import net.kyori.adventure.bossbar.BossBar;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import org.slf4j.Logger;

import java.time.Duration;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.atomic.AtomicBoolean;

@Plugin(
        id = "sherycraft-queue",
        name = "SheryCraft Queue",
        version = "2.0",
        description = "Production Grade Queue System",
        authors = {"Antigravity"},
        dependencies = {
                @com.velocitypowered.api.plugin.Dependency(id = "limboapi")
        }
)
public class SheryCraftQueuePlugin {

    private final ProxyServer server;
    private final Logger logger;
    private Limbo limboServer;
    
    // The Queue
    private final ConcurrentLinkedQueue<Player> waitingPlayers = new ConcurrentLinkedQueue<>();
    private final AtomicBoolean isBackendOnline = new AtomicBoolean(false);
    
    @Inject
    public SheryCraftQueuePlugin(ProxyServer server, Logger logger) {
        this.server = server;
        this.logger = logger;
    }

    @Subscribe
    public void onProxyInitialization(ProxyInitializeEvent event) {
        LimboFactory factory = (LimboFactory) server.getPluginManager().getPlugin("limboapi")
                .flatMap(pluginContainer -> pluginContainer.getInstance())
                .orElseThrow(() -> new IllegalStateException("LimboAPI is required but not loaded!"));

        VirtualWorld world = factory.createVirtualWorld(Dimension.OVERWORLD, 0, 0, 0, 0f, 0f);
        this.limboServer = factory.createLimbo(world);
        this.limboServer.setName("SheryCraft Waiting Room");

        logger.info("SheryCraft Queue v2.0 initialized.");
        
        // Start the global ping task
        startGlobalPingTask();
        // Start the queue processing task
        startQueueProcessor();
    }

    @Subscribe
    public void onPlayerJoin(LoginLimboRegisterEvent event) {
        Player player = event.getPlayer();
        RegisteredServer target = server.getServer("backend-server").orElse(null);

        if (target == null) {
            logger.warn("backend-server not found in Velocity configuration!");
            return;
        }

        // Use the native LimboAPI callback to completely cancel the default join process
        event.addOnJoinCallback(() -> {
            spawnInLimboAndWait(player);
        });
    }

    private void spawnInLimboAndWait(Player player) {
        BossBar bossBar = BossBar.bossBar(
                Component.text("Connecting to SheryCraft...", NamedTextColor.AQUA),
                1.0f,
                BossBar.Color.BLUE,
                BossBar.Overlay.PROGRESS
        );

        limboServer.spawnPlayer(player, new LimboSessionHandler() {
            @Override
            public void onSpawn(Limbo server, LimboPlayer limboPlayer) {
                limboPlayer.disableFalling();
                player.showBossBar(bossBar);
                
                // Add to queue
                if (!waitingPlayers.contains(player)) {
                    waitingPlayers.add(player);
                }
            }

            @Override
            public void onDisconnect() {
                player.hideBossBar(bossBar);
                waitingPlayers.remove(player);
            }
        });
        
        // Start a personal UI updater for the bossbar (just visual animation)
        startBossBarAnimation(player, bossBar);
    }

    private void startBossBarAnimation(Player player, BossBar bossBar) {
        server.getScheduler().buildTask(this, (task) -> {
            if (!player.isActive() || !waitingPlayers.contains(player)) {
                player.hideBossBar(bossBar);
                task.cancel();
                return;
            }

            // Simple loading animation
            float newProgress = bossBar.progress() - 0.05f;
            if (newProgress <= 0.0f) newProgress = 1.0f;
            bossBar.progress(newProgress);

            // Update text based on position
            int position = getQueuePosition(player);
            if (isBackendOnline.get()) {
                bossBar.name(Component.text("Server Online! You are #" + position + " in queue...", NamedTextColor.GREEN));
                bossBar.color(BossBar.Color.GREEN);
            } else {
                bossBar.name(Component.text("Booting Server... (Queue: " + position + "/" + waitingPlayers.size() + ")", NamedTextColor.YELLOW));
                bossBar.color(BossBar.Color.YELLOW);
            }
        }).repeat(Duration.ofMillis(500)).schedule();
    }
    
    private int getQueuePosition(Player player) {
        int pos = 1;
        for (Player p : waitingPlayers) {
            if (p.equals(player)) return pos;
            pos++;
        }
        return pos;
    }

    private void startGlobalPingTask() {
        // Ping the server once every 2 seconds
        server.getScheduler().buildTask(this, (task) -> {
            RegisteredServer target = server.getServer("backend-server").orElse(null);
            if (target != null) {
                target.ping().whenComplete((ping, err) -> {
                    boolean online = (err == null);
                    if (online != isBackendOnline.get()) {
                        isBackendOnline.set(online);
                        if (online) {
                            logger.info("Backend server is now ONLINE! Processing queue...");
                        } else {
                            logger.warn("Backend server is OFFLINE! Pausing queue...");
                        }
                    }
                });
            }
        }).repeat(Duration.ofSeconds(2)).schedule();
    }

    private void startQueueProcessor() {
        // Send 4 players per second if online
        server.getScheduler().buildTask(this, (task) -> {
            if (isBackendOnline.get()) {
                RegisteredServer target = server.getServer("backend-server").orElse(null);
                if (target != null) {
                    for (int i = 0; i < 2; i++) {
                        Player p = waitingPlayers.poll();
                        if (p != null && p.isActive()) {
                            p.createConnectionRequest(target).fireAndForget();
                        } else if (p == null) {
                            break;
                        }
                    }
                }
            }
        }).repeat(Duration.ofMillis(500)).schedule();
    }
}
