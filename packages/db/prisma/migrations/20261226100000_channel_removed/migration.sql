-- The owner disconnected the number in the panel: the channel stays (conversation history) but
-- nothing is routed to it and nothing is sent through it.
ALTER TYPE "ChannelStatus" ADD VALUE 'removed';
