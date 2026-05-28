package com.sherycraft.auth.client;

import net.minecraft.client.Minecraft;
import net.minecraft.network.FriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.ResourceLocation;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.fml.common.Mod;
import net.neoforged.neoforge.client.event.ClientPlayerNetworkEvent;
import net.neoforged.neoforge.network.event.RegisterPayloadHandlersEvent;
import net.neoforged.neoforge.network.PacketDistributor;
import java.nio.charset.StandardCharsets;

@Mod("sherycraftauth")
public class SheryCraftAuthMod {

    public static final ResourceLocation AUTH_CHANNEL = ResourceLocation.fromNamespaceAndPath("sherycraft", "auth");

    public SheryCraftAuthMod(IEventBus modEventBus) {
        modEventBus.addListener(this::registerPayloads);
    }

    public void registerPayloads(final RegisterPayloadHandlersEvent event) {
        // Register the payload so NeoForge knows about it
        event.registrar("sherycraft")
            .playToServer(AuthPayload.TYPE, AuthPayload.STREAM_CODEC, (payload, context) -> {
                // Client only sends this, doesn't receive
            });
    }

    @EventBusSubscriber(modid = "sherycraftauth", bus = EventBusSubscriber.Bus.GAME, value = Dist.CLIENT)
    public static class ClientEvents {
        @SubscribeEvent
        public static void onPlayerLogin(ClientPlayerNetworkEvent.LoggingIn event) {
            String token = System.getProperty("launcher.token", "");
            if (token != null && !token.isEmpty()) {
                PacketDistributor.sendToServer(new AuthPayload(token));
            }
        }
    }

    public record AuthPayload(String token) implements CustomPacketPayload {
        public static final Type<AuthPayload> TYPE = new Type<>(AUTH_CHANNEL);
        
        public static final StreamCodec<FriendlyByteBuf, AuthPayload> STREAM_CODEC = StreamCodec.ofMember(
            AuthPayload::write,
            AuthPayload::new
        );

        public AuthPayload(FriendlyByteBuf buffer) {
            this(buffer.readUtf());
        }

        public void write(FriendlyByteBuf buffer) {
            buffer.writeUtf(this.token);
        }

        @Override
        public Type<? extends CustomPacketPayload> type() {
            return TYPE;
        }
    }
}
