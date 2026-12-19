import { Broadcast, BroadcastOthers, Emit, Message, Namespace, OnConnectionAttempt, PeerContext } from '@vercube/ws';

@Namespace('/rooms/:room')
export class ChatGateway {
  @OnConnectionAttempt()
  public connect(query: { name: string; token: string }): { name: string } | false {
    return query.token === 'let-me-in' ? { name: query.name } : false;
  }

  @Message({ event: 'message' })
  @Broadcast('message')
  public message(@PeerContext('name') name: string): { from: string } {
    return { from: name };
  }

  @Message({ event: 'typing' })
  @BroadcastOthers('typing')
  public typing(@PeerContext('name') name: string): { from: string } {
    return { from: name };
  }

  @Message({ event: 'ping' })
  @Emit('pong')
  public ping(): { at: number } {
    return { at: Date.now() };
  }
}
