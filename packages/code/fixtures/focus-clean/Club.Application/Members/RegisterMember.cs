// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Application.Members;

public record RegisterMemberCommand(string Name);

public class RegisterMemberCommandHandler
{
    public Task Handle(RegisterMemberCommand command) => Task.CompletedTask;
}

public record MemberDto(Guid Id, string Name);
